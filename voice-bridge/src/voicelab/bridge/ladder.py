
from __future__ import annotations

import os
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any

__all__ = [
    "DEFAULT_FALLBACK",
    "DEFAULT_PRIMARY",
    "LADDER_ENV",
    "Breaker",
    "Ladder",
    "Rung",
    "get_ladder",
    "reset_ladder",
]

LADDER_ENV = "VOICELAB_LADDER"
STALL_ENV = "VOICELAB_LADDER_STALL_S"
TRIPS_ENV = "VOICELAB_LADDER_TRIPS"
WINDOW_ENV = "VOICELAB_LADDER_WINDOW_S"
COOLDOWN_ENV = "VOICELAB_LADDER_COOLDOWN_S"

DEFAULT_PRIMARY = "gemini-4-live"
DEFAULT_FALLBACK = "gemini-3.8-live"
DEFAULT_LANE = "direct"


@dataclass(frozen=True)
class Rung:
    model: str
    lane: str = DEFAULT_LANE

    @property
    def label(self) -> str:
        return f"{self.lane}:{self.model}"

    @classmethod
    def parse(cls, item: str) -> Rung:
        text = item.strip()
        if not text:
            raise ValueError("an empty rung")
        lane, sep, model = text.partition(":")
        if not sep:
            return cls(model=text)
        if not lane.strip() or not model.strip():
            raise ValueError(f"a rung is lane:model, got {item!r}")
        return cls(model=model.strip(), lane=lane.strip())


@dataclass
class Breaker:

    max_trips: int = 2
    window_s: float = 300.0
    cooldown_s: float = 120.0
    trips: deque[tuple[float, str]] = field(default_factory=deque)
    open_until: float = 0.0
    last_reason: str | None = None
    served: int = 0

    def trip(self, reason: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        self.last_reason = reason
        self.trips.append((now, reason))
        self._prune(now)
        if len(self.trips) >= self.max_trips and now >= self.open_until:
            self.open_until = now + self.cooldown_s
            return True
        return False

    def is_open(self, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        return now < self.open_until

    def clear(self) -> None:
        self.trips.clear()
        self.open_until = 0.0
        self.served += 1

    def _prune(self, now: float) -> None:
        while self.trips and now - self.trips[0][0] > self.window_s:
            self.trips.popleft()

    def snapshot(self, now: float | None = None) -> dict[str, Any]:
        now = time.monotonic() if now is None else now
        self._prune(now)
        return {
            "state": "cooldown" if self.is_open(now) else "ok",
            "trips": len(self.trips),
            "cooldown_left_s": round(max(0.0, self.open_until - now), 1),
            "last_reason": self.last_reason,
            "served": self.served,
        }


class Ladder:
    def __init__(
        self,
        rungs: tuple[Rung, ...],
        *,
        stall_s: float = 4.0,
        max_trips: int = 2,
        window_s: float = 300.0,
        cooldown_s: float = 120.0,
    ) -> None:
        if not rungs:
            raise ValueError("a ladder needs at least one rung")
        seen: set[str] = set()
        for rung in rungs:
            if rung.label in seen:
                raise ValueError(f"rung {rung.label} appears twice")
            seen.add(rung.label)
        self.rungs = rungs
        self.stall_s = max(0.0, stall_s)
        self._breakers = {
            rung.label: Breaker(max_trips=max_trips, window_s=window_s, cooldown_s=cooldown_s)
            for rung in rungs
        }
        self._lock = threading.Lock()

    @property
    def primary(self) -> Rung:
        return self.rungs[0]

    def for_lane(self, lane: str) -> Ladder | None:
        rungs = tuple(r for r in self.rungs if r.lane == lane)
        if not rungs:
            return None
        if len(rungs) == len(self.rungs):
            return self
        view = Ladder.__new__(Ladder)
        view.rungs = rungs
        view.stall_s = self.stall_s
        view._breakers = self._breakers
        view._lock = self._lock
        return view

    def breaker(self, rung: Rung) -> Breaker:
        return self._breakers[rung.label]

    def order(self, now: float | None = None) -> list[Rung]:
        now = time.monotonic() if now is None else now
        with self._lock:
            healthy = [r for r in self.rungs if not self._breakers[r.label].is_open(now)]
            resting = [r for r in self.rungs if self._breakers[r.label].is_open(now)]
        return healthy + resting

    def trip(self, rung: Rung, reason: str, now: float | None = None) -> bool:
        with self._lock:
            return self._breakers[rung.label].trip(reason, now)

    def served(self, rung: Rung) -> None:
        with self._lock:
            self._breakers[rung.label].clear()

    def snapshot(self, now: float | None = None) -> dict[str, Any]:
        now = time.monotonic() if now is None else now
        with self._lock:
            rungs = [
                {"lane": r.lane, "model": r.model, **self._breakers[r.label].snapshot(now)}
                for r in self.rungs
            ]
        return {"stall_s": self.stall_s, "rungs": rungs}

    @classmethod
    def from_env(cls, env: dict[str, str] | None = None) -> Ladder:
        source = os.environ if env is None else env
        raw = (source.get(LADDER_ENV) or "").strip()
        if raw:
            rungs = tuple(Rung.parse(item) for item in raw.split(",") if item.strip())
        elif (source.get("VOICELAB_MODEL") or "").strip():
            rungs = (Rung(model=source["VOICELAB_MODEL"].strip()),)
        else:
            rungs = (Rung(model=DEFAULT_PRIMARY), Rung(model=DEFAULT_FALLBACK))
        return cls(
            rungs,
            stall_s=_float(source, STALL_ENV, 4.0),
            max_trips=max(1, int(_float(source, TRIPS_ENV, 2))),
            window_s=_float(source, WINDOW_ENV, 300.0),
            cooldown_s=_float(source, COOLDOWN_ENV, 120.0),
        )


def _float(source: Any, name: str, default: float) -> float:
    try:
        return max(0.0, float(source.get(name, str(default))))
    except (TypeError, ValueError):
        return default


_LADDER: Ladder | None = None
_LADDER_KEY: tuple[str, ...] | None = None


def _env_key() -> tuple[str, ...]:
    return tuple(
        os.getenv(name, "")
        for name in (LADDER_ENV, "VOICELAB_MODEL", STALL_ENV, TRIPS_ENV, WINDOW_ENV, COOLDOWN_ENV)
    )


def get_ladder() -> Ladder:
    global _LADDER, _LADDER_KEY
    key = _env_key()
    if _LADDER is None or key != _LADDER_KEY:
        _LADDER = Ladder.from_env()
        _LADDER_KEY = key
    return _LADDER


def reset_ladder() -> None:
    global _LADDER, _LADDER_KEY
    _LADDER = None
    _LADDER_KEY = None
