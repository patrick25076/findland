
from __future__ import annotations

import json
import math
import time
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from voicelab.harness.trace import CallTrace


def _clip_json(value: dict[str, Any], limit: int = 600) -> dict[str, Any]:
    try:
        rendered = json.dumps(value, ensure_ascii=False, default=str)
    except Exception:
        rendered = repr(value)
    if len(rendered) <= limit:
        return value
    return {"_clipped": rendered[:limit] + "…", "_chars": len(rendered)}


SCHEMA_VERSION = 1


def _percentile(values: list[float], q: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    idx = (len(ordered) - 1) * q
    lo, hi = math.floor(idx), math.ceil(idx)
    if lo == hi:
        return ordered[lo]
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (idx - lo)


@dataclass
class Scorecard:

    lane: str
    carrier: str
    call_id: str | None = None
    greeting_ms: float | None = None
    responses_ms: list[float] = field(default_factory=list)
    barge_ins: list[dict] = field(default_factory=list)
    hangs: int = 0
    interruptions: int = 0
    errors: list[str] = field(default_factory=list)
    started_at: float | None = None
    ended_at: float | None = None
    audio_in_bytes: int = 0
    audio_out_bytes: int = 0

    model: str | None = None
    inbound_encoding: str | None = None
    outbound_encoding: str | None = None
    vantage: str = "bridge"

    persona: str | None = None
    tenant: str | None = None
    hangup: str | None = None
    caller_level: dict[str, float] | None = None

    caller_audio: str | None = None
    caller_voice: str | None = None
    speech_cache: dict[str, int] | None = None

    resampler: dict[str, Any] | None = None

    tools: list[dict[str, Any]] = field(default_factory=list)
    transcript: list[dict[str, Any]] = field(default_factory=list)
    marks: list[dict[str, Any]] = field(default_factory=list)
    tenant_report: dict[str, Any] | None = None
    listener: list[dict[str, Any]] = field(default_factory=list)
    log: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        self._t0: float | None = None
        self._greeting_t0: float | None = None
        self._pending_user_end: float | None = None
        self.trace = CallTrace(self.elapsed_ms)
        self.trace_file: str | None = None


    def start(self, call_id: str | None = None) -> None:
        self.started_at = time.time()
        self._t0 = time.monotonic()
        self._greeting_t0 = self._t0
        if call_id is not None:
            self.call_id = call_id

    def finish(self) -> None:
        if self.ended_at is None:
            self.ended_at = time.time()

    @property
    def duration_s(self) -> float | None:
        if self.started_at is None or self.ended_at is None:
            return None
        return self.ended_at - self.started_at

    def elapsed_ms(self) -> float:
        return 0.0 if self._t0 is None else (time.monotonic() - self._t0) * 1000.0


    def mark_greeting_sent(self) -> None:
        self._greeting_t0 = time.monotonic()

    def mark_user_speech_end(self) -> None:
        self._pending_user_end = time.monotonic()

    def mark_bot_audio_start(self) -> float | None:
        now = time.monotonic()
        if self.greeting_ms is None and self._greeting_t0 is not None:
            self.greeting_ms = (now - self._greeting_t0) * 1000.0
            self._pending_user_end = None
            self.trace.event("greeting.timed", ms=round(self.greeting_ms, 1))
            return self.greeting_ms
        if self._pending_user_end is not None:
            latency = (now - self._pending_user_end) * 1000.0
            self._pending_user_end = None
            self.responses_ms.append(latency)
            self.trace.event("reply.timed", n=len(self.responses_ms), ms=round(latency, 1))
            return latency
        return None

    def mark_hang(self) -> None:
        self.hangs += 1
        self.trace.event("hang", n=self.hangs)

    def mark_barge_in(
        self,
        *,
        dropped_bytes: int = 0,
        flush_ms: float | None = None,
        note: str | None = None,
    ) -> dict:
        entry: dict[str, Any] = {
            "at_ms": round(self.elapsed_ms(), 1),
            "dropped_bytes": dropped_bytes,
            "flush_ms": None if flush_ms is None else round(flush_ms, 1),
        }
        if note:
            entry["note"] = note
        self.barge_ins.append(entry)
        self.interruptions += 1
        self.trace.event("barge_in", dropped_bytes=dropped_bytes, flush_ms=entry["flush_ms"])
        return entry

    def mark_error(self, message: str) -> None:
        self.errors.append(f"+{self.elapsed_ms():.0f}ms {message}")

    def mark_tool(
        self,
        name: str,
        ms: float,
        ok: bool,
        *,
        args: Mapping[str, Any] | None = None,
        result: Mapping[str, Any] | None = None,
        error: str | None = None,
    ) -> None:
        entry: dict[str, Any] = {
            "name": name,
            "ms": round(ms, 1),
            "ok": ok,
            "at_ms": self.elapsed_ms(),
        }
        if args is not None:
            entry["args"] = _clip_json(dict(args))
        if result is not None:
            entry["result"] = _clip_json(dict(result))
        if error:
            entry["error"] = error[:300]
        self.tools.append(entry)

    def mark_event(self, name: str, **detail: Any) -> None:
        mark: dict[str, Any] = {"name": name, "at_ms": round(self.elapsed_ms(), 1)}
        if detail:
            mark.update(detail)
        self.marks.append(mark)
        self.trace.event(f"mark.{name}", **detail)

    def add_transcript(self, role: str, text: str) -> None:
        line = text.strip()
        if not line:
            return
        self.transcript.append({"at_ms": round(self.elapsed_ms(), 1), "role": role, "text": line})

    def add_audio_in(self, n: int) -> None:
        self.audio_in_bytes += n

    def add_audio_out(self, n: int) -> None:
        self.audio_out_bytes += n


    def p50(self) -> float | None:
        return _percentile(self.responses_ms, 0.50)

    def p95(self) -> float | None:
        return _percentile(self.responses_ms, 0.95)

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema": SCHEMA_VERSION,
            "lane": self.lane,
            "carrier": self.carrier,
            "call_id": self.call_id,
            "model": self.model,
            "persona": self.persona,
            "tenant": self.tenant,
            "hangup": self.hangup,
            "vantage": self.vantage,
            "caller_audio": self.caller_audio,
            "caller_voice": self.caller_voice,
            "speech_cache": None if self.speech_cache is None else dict(self.speech_cache),
            "inbound_encoding": self.inbound_encoding,
            "outbound_encoding": self.outbound_encoding,
            "started_at": self.started_at,
            "ended_at": self.ended_at,
            "duration_s": self.duration_s,
            "greeting_ms": self.greeting_ms,
            "responses_ms": list(self.responses_ms),
            "response_count": len(self.responses_ms),
            "p50_ms": self.p50(),
            "p95_ms": self.p95(),
            "barge_ins": list(self.barge_ins),
            "interruptions": self.interruptions,
            "hangs": self.hangs,
            "errors": list(self.errors),
            "audio_in_bytes": self.audio_in_bytes,
            "audio_out_bytes": self.audio_out_bytes,
            "caller_level": None if self.caller_level is None else dict(self.caller_level),
            "transcript": [dict(line) for line in self.transcript],
            "marks": [dict(mark) for mark in self.marks],
            "tenant_report": None if self.tenant_report is None else dict(self.tenant_report),
            "listener": [dict(v) for v in self.listener],
            "log": list(self.log),
            "resampler": None if self.resampler is None else dict(self.resampler),
            "tools": [dict(t) for t in self.tools],
            "trace_file": self.trace_file,
        }

    @property
    def filename(self) -> str:
        stamp = time.strftime("%Y%m%dT%H%M%S", time.gmtime(self.started_at or time.time()))
        parts = [stamp, self.lane, self.carrier]
        if self.persona:
            parts.append(self.persona[:40])
        parts += [self.vantage, (self.call_id or "nocall")[:40]]
        safe = ["".join(c if (c.isalnum() or c in "._-") else "_" for c in p) for p in parts]
        return "-".join(safe) + ".json"

    def write(self, path: str | Path) -> Path:
        target = Path(path)
        if target.suffix != ".json":
            target = target / self.filename
        target.parent.mkdir(parents=True, exist_ok=True)
        if len(self.trace):
            sidecar = target.with_name(target.name[: -len(".json")] + ".trace.jsonl")
            self.trace.write(sidecar)
            self.trace_file = sidecar.name
        target.write_text(json.dumps(self.to_dict(), indent=2), encoding="utf-8")
        return target

    def audio_note(self) -> str:
        if self.caller_audio is None:
            return ""
        if self.caller_audio == "tone":
            return "caller-audio=TONE (post-greeting latencies are NOT a measurement)"
        voice = f"/{self.caller_voice}" if self.caller_voice else ""
        return f"caller-audio={self.caller_audio}{voice}"

    def summary(self) -> str:

        def ms(v: float | None) -> str:
            return "--" if v is None else f"{v:.0f}ms"

        if self.resampler is None:
            cost = "resampler=not-ours"
        elif self.resampler.get("bypassed"):
            cost = "resampler=BYPASSED (no floor in these numbers)"
        else:
            r = self.resampler
            flag = " DEGRADED" if r.get("degraded") else ""
            cost = (
                f"resampler={r.get('backend')}/{r.get('quality')}{flag} "
                f"floor~{r.get('round_trip_floor_ms', 0):.0f}ms"
                f"(onset {r.get('outbound_onset_ms', 0):.0f}"
                f"+in {r.get('inbound_backlog_mean_ms', 0):.0f})"
            )
        said = self.audio_note()
        who = "/".join(x for x in (self.lane, self.carrier, self.persona) if x)
        return (
            f"[{who}] greeting={ms(self.greeting_ms)} "
            f"p50={ms(self.p50())} p95={ms(self.p95())} "
            f"turns={len(self.responses_ms)} barge-ins={self.interruptions} "
            f"hangs={self.hangs} errors={len(self.errors)} {cost}"
            f"{' ' + said if said else ''}"
        )
