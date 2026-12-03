"""Rate limits and a short cache for calls that reach the FindLand app (its search can build and save businesses
through Keenable, which costs money).

A token bucket per caller and one shared bucket for everyone: a caller over its share, or all callers together
over the total, is refused with how many seconds to wait. The caller is the client IP from `X-Real-IP`, which
Railway's proxy sets; a client-supplied `X-Forwarded-For` is never read. Buckets live in this one process.
"""

import time
from collections import OrderedDict
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Final

MAX_KEYS: Final = 10_000


@dataclass
class Bucket:
    per_minute: float
    burst: float
    tokens: float
    at: float

    def take(self, now: float) -> float:
        """0 when a token was taken, else the seconds until one is free."""
        self.tokens = min(self.burst, self.tokens + (now - self.at) * self.per_minute / 60)
        self.at = now
        if self.tokens >= 1:
            self.tokens -= 1
            return 0.0
        return (1 - self.tokens) * 60 / self.per_minute


class Limiter:
    """`per_minute` and `burst` for each caller, `total_per_minute` for all callers together."""

    def __init__(self, *, per_minute: float, burst: float, total_per_minute: float, clock: Callable[[], float] = time.monotonic) -> None:
        self.per_minute, self.burst = per_minute, burst
        self.clock = clock
        self._total = Bucket(total_per_minute, total_per_minute / 4, total_per_minute / 4, clock())
        self._callers: OrderedDict[str, Bucket] = OrderedDict()

    def wait(self, caller: str) -> float:
        """0 when the call may go now, else the seconds to wait. A refused call uses no token."""
        now = self.clock()
        b = self._callers.pop(caller, None) or Bucket(self.per_minute, self.burst, self.burst, now)
        self._callers[caller] = b  # most recent last; the oldest is dropped past MAX_KEYS
        while len(self._callers) > MAX_KEYS:
            self._callers.popitem(last=False)
        mine = b.take(now)
        if mine:
            return mine
        everyone = self._total.take(now)
        if everyone:
            b.tokens += 1  # give the caller's token back: the refusal was not theirs
            return everyone
        return 0.0


def client_ip(headers: Mapping[str, str], peer: str | None) -> str:
    real = headers.get("x-real-ip", "").strip()
    return real[:64] if real else (peer or "unknown")


class Cache[T]:
    """At most `size` answers, each kept `seconds`."""

    def __init__(self, *, seconds: float, size: int = 512, clock: Callable[[], float] = time.monotonic) -> None:
        self.seconds, self.size, self.clock = seconds, size, clock
        self._items: OrderedDict[str, tuple[float, T]] = OrderedDict()

    def get(self, key: str) -> tuple[bool, T | None]:
        hit = self._items.get(key)
        if hit is None or self.clock() - hit[0] > self.seconds:
            self._items.pop(key, None)
            return False, None
        return True, hit[1]

    def put(self, key: str, value: T) -> None:
        self._items[key] = (self.clock(), value)
        self._items.move_to_end(key)
        while len(self._items) > self.size:
            self._items.popitem(last=False)
