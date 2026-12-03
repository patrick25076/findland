
from __future__ import annotations

import json
from collections.abc import Callable, Iterable, Mapping
from pathlib import Path
from typing import Any

__all__ = ["BUCKET_MS", "CallTrace", "audio_seconds", "medians", "read", "turns"]

BUCKET_MS = 1000.0
TEXT_CLIP = 240
TURN_STARTS = ("vad.end", "greeting.kickoff")
TURN_NOTES = ("mid_speech_stall", "post_tool_stall", "turn_watch", "listener_correction")


def _clip(value: Any) -> Any:
    if isinstance(value, str) and len(value) > TEXT_CLIP:
        return value[:TEXT_CLIP] + "…"
    return value


class CallTrace:

    def __init__(self, clock: Callable[[], float]) -> None:
        self._clock = clock
        self.events: list[dict[str, Any]] = []
        self._buckets: dict[str, dict[str, Any]] = {}


    def event(self, kind: str, **detail: Any) -> dict[str, Any]:
        entry: dict[str, Any] = {"t": round(self._clock(), 1), "k": kind}
        for key, value in detail.items():
            if isinstance(value, dict):
                value = {k: _clip(v) for k, v in value.items()}
            entry[key] = _clip(value)
        self.events.append(entry)
        return entry

    def audio(
        self,
        stream: str,
        nbytes: int,
        *,
        ms: float | None = None,
        rms: int | None = None,
        speech: bool = False,
    ) -> None:
        now = self._clock()
        start = float(int(now // BUCKET_MS) * BUCKET_MS)
        bucket = self._buckets.get(stream)
        if bucket is None or bucket["t"] != start:
            if bucket is not None:
                self._close(bucket)
            bucket = {
                "t": start,
                "k": "audio",
                "s": stream,
                "chunks": 0,
                "bytes": 0,
                "ms": 0.0,
                "speech_ms": 0.0,
                "rms_max": 0,
            }
            self._buckets[stream] = bucket
        bucket["chunks"] += 1
        bucket["bytes"] += int(nbytes)
        if ms:
            bucket["ms"] += float(ms)
            if speech:
                bucket["speech_ms"] += float(ms)
        if rms is not None and rms > bucket["rms_max"]:
            bucket["rms_max"] = int(rms)

    def _close(self, bucket: dict[str, Any]) -> None:
        bucket["ms"] = round(bucket["ms"], 1)
        bucket["speech_ms"] = round(bucket["speech_ms"], 1)
        self.events.append(bucket)

    def flush(self) -> None:
        for bucket in self._buckets.values():
            self._close(bucket)
        self._buckets.clear()


    def __len__(self) -> int:
        return len(self.events) + len(self._buckets)

    def to_list(self) -> list[dict[str, Any]]:
        self.flush()
        return sorted(self.events, key=lambda e: float(e.get("t") or 0.0))

    def write(self, path: str | Path) -> Path:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        lines = [json.dumps(e, ensure_ascii=False, default=str) for e in self.to_list()]
        target.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        return target


def read(path: str | Path) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    try:
        text = Path(path).read_text(encoding="utf-8")
    except OSError:
        return out
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except ValueError:
            continue
        if isinstance(item, dict):
            out.append(item)
    out.sort(key=lambda e: float(e.get("t") or 0.0))
    return out


def _delta(a: float | None, b: float | None) -> float | None:
    if a is None or b is None:
        return None
    return round(a - b, 1)


def _say(turn: dict[str, Any], event: Mapping[str, Any]) -> None:
    text = str(event.get("text") or "").strip()
    said = turn["answered_said"]
    if not text or len(" ".join(said)) > 160:
        return
    if said and said[-1] == text:
        return
    said.append(text)


def _segments(turn: dict[str, Any], hold_ms: float) -> list[dict[str, Any]]:
    start, first_audio, wire = turn["start"], turn["first_audio"], turn["wire"]
    if first_audio is None:
        return []
    out: list[dict[str, Any]] = []
    if turn["why"] == "greeting":
        if start > 0:
            out.append({"kind": "setup", "ms": round(start, 1)})
    elif hold_ms:
        out.append({"kind": "gate", "ms": round(hold_ms, 1)})
    cursor = start
    for call_at, result_at in sorted(turn.get("tool_intervals", [])):
        lo, hi = max(cursor, call_at), min(first_audio, result_at)
        if hi <= lo:
            continue
        out.append({"kind": "model", "ms": round(lo - cursor, 1)})
        out.append({"kind": "tool", "ms": round(hi - lo, 1)})
        cursor = hi
    out.append({"kind": "model", "ms": round(first_audio - cursor, 1)})
    if wire is not None:
        out.append({"kind": "path", "ms": round(wire - first_audio, 1)})
    return [s for s in out if float(s["ms"]) >= 0]


def _finish(turn: dict[str, Any], hold_ms: float = 0.0) -> dict[str, Any]:
    start = turn["start"]
    tools = turn["tools"]
    tool_ms = round(sum(float(t.get("ms") or 0.0) for t in tools), 1) if tools else None
    first_audio = turn["first_audio"]
    wire = turn["wire"]
    owed_from = turn["tool_result"] if turn["tool_result"] is not None else start
    segments = _segments(turn, hold_ms)
    said = turn.get("answered_said") or []
    return {
        "segments": segments,
        "waited_ms": round(sum(float(s["ms"]) for s in segments), 1) if segments else None,
        "said": turn.get("said") or "",
        "answered_said": said,
        "overtaken": bool(turn.get("overtaken")),
        "unanswered_silence_ms": turn.get("unanswered_silence_ms"),
        "n": turn["n"],
        "at_s": round(start / 1000.0, 1),
        "why": turn["why"],
        "scored": turn["scored"],
        "unscored_reason": turn.get("unscored_reason"),
        "heard_ms": _delta(turn["heard"], start),
        "to_tool_ms": _delta(turn["tool_call"], start),
        "tools": [str(t.get("name") or "?") for t in tools],
        "tool_ms": tool_ms,
        "tool_failed": any(t.get("failed") or not t.get("ok", True) for t in tools),
        "after_tool_ms": _delta(first_audio, turn["tool_result"]),
        "think_ms": _delta(first_audio, owed_from),
        "path_ms": _delta(wire, first_audio),
        "total_ms": _delta(wire, start),
        "answered": wire is not None,
        "notes": turn["notes"],
    }


def turns(events: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    hold_ms = 0.0
    last_caller = ""
    open_reply: list[str] | None = None
    vad_start: float | None = None
    heard_during: float | None = None
    for e in events:
        kind = str(e.get("k") or "")
        if kind == "audio":
            continue
        t = float(e.get("t") or 0.0)
        if kind == "bridge.config":
            try:
                hold_ms = float(e.get("silence_hold_ms") or 0.0)
            except (TypeError, ValueError):
                hold_ms = 0.0
            continue
        if kind == "shadow.line":
            line = str(e.get("text") or "")
            if cur is not None and not cur["said"]:
                cur["said"] = line
            else:
                last_caller = line
        if kind == "vad.start":
            if cur is not None and cur["first_audio"] is None:
                cur.setdefault("unanswered_silence_ms", round(max(0.0, t - cur["start"]), 1))
            vad_start = t
            heard_during = None
            continue
        if kind == "model.transcript.in" and vad_start is not None and heard_during is None:
            heard_during = t
        if kind in TURN_STARTS:
            if kind == "vad.end" and e.get("scored") is False:
                rows.append(
                    {
                        "n": len(rows) + 1,
                        "at_s": t / 1000,
                        "why": "caller stopped",
                        "scored": False,
                        "unscored_reason": e.get("why") or "overlap",
                        "answered": False,
                        "waited_ms": None,
                        "total_ms": None,
                        "segments": [],
                        "tools": [],
                        "notes": [],
                        "said": "",
                        "answered_said": "",
                    }
                )
                continue
            if cur is not None:
                cur["overtaken"] = cur["first_audio"] is None
                rows.append(_finish(cur, hold_ms))
            taken, last_caller = last_caller, ""
            cur = {
                "n": len(rows) + 1,
                "start": t,
                "why": "greeting" if kind == "greeting.kickoff" else "caller stopped",
                "scored": True if kind == "greeting.kickoff" else bool(e.get("scored", True)),
                "unscored_reason": e.get("why") or "overlapping speech / model already answering",
                "heard": heard_during if kind == "vad.end" else None,
                "tool_call": None,
                "tools": [],
                "tool_result": None,
                "tool_intervals": [],
                "pending_tool": None,
                "first_audio": None,
                "wire": None,
                "notes": [],
                "said": taken,
                "answered_said": [],
            }
            continue
        if cur is None:
            if kind == "model.transcript.out" and open_reply is not None:
                _say({"answered_said": open_reply}, e)
            continue
        if kind == "model.transcript.in":
            if cur["heard"] is None:
                cur["heard"] = t
        elif kind == "model.tool_call":
            if cur["tool_call"] is None:
                cur["tool_call"] = t
            if cur["pending_tool"] is None:
                cur["pending_tool"] = t
        elif kind == "tool.end":
            cur["tools"].append(dict(e))
        elif kind == "model.tool_result":
            cur["tool_result"] = t
            if cur["pending_tool"] is not None:
                cur["tool_intervals"].append((cur["pending_tool"], t))
                cur["pending_tool"] = None
        elif kind == "model.audio.first":
            if cur["first_audio"] is None:
                cur["first_audio"] = t
        elif kind == "model.transcript.out":
            _say(cur, e)
        elif kind == "wire.first":
            if cur["first_audio"] is not None and cur["wire"] is None:
                cur["wire"] = t
                rows.append(_finish(cur, hold_ms))
                spoken = cur["answered_said"]
                cur = None
                open_reply = spoken
        elif kind == "barge_in":
            cur["notes"].append("barge-in")
        elif kind == "hang":
            cur["notes"].append("hang")
        elif kind.startswith("mark.") and kind[5:] in TURN_NOTES:
            cur["notes"].append(kind[5:])
    if cur is not None:
        rows.append(_finish(cur, hold_ms))
    rows.sort(key=lambda row: float(row.get("at_s") or 0))
    for number, row in enumerate(rows, 1):
        row["n"] = number
        said = row.get("answered_said")
        if isinstance(said, list):
            row["answered_said"] = " ".join(said).strip()
    return rows


def medians(rows: Iterable[dict[str, Any]]) -> dict[str, float]:
    by_kind: dict[str, list[float]] = {}
    for row in rows:
        if not row.get("answered") or not row.get("scored") or row.get("why") == "greeting":
            continue
        totals: dict[str, float] = {}
        for seg in row.get("segments") or []:
            totals[str(seg["kind"])] = totals.get(str(seg["kind"]), 0.0) + float(seg["ms"])
        for kind, ms in totals.items():
            by_kind.setdefault(kind, []).append(ms)
    out: dict[str, float] = {}
    for kind, values in by_kind.items():
        values.sort()
        mid = len(values) // 2
        out[kind] = values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2.0
    return out


def audio_seconds(events: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    by_second: dict[float, dict[str, Any]] = {}
    for e in events:
        if e.get("k") != "audio":
            continue
        t = float(e.get("t") or 0.0)
        row = by_second.setdefault(t, {"t": t})
        row[str(e.get("s") or "?")] = {
            "bytes": int(e.get("bytes") or 0),
            "ms": float(e.get("ms") or 0.0),
            "speech_ms": float(e.get("speech_ms") or 0.0),
            "rms_max": int(e.get("rms_max") or 0),
            "chunks": int(e.get("chunks") or 0),
        }
    return [by_second[t] for t in sorted(by_second)]
