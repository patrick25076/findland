"""Self-test: an AI owner picks up, the assistant makes its call, both over the bridge's own audio path.

Two legs of the running bridge are opened on its browser carrier: the assistant (the same persona, tool and
session code a phone call gets, with a dry store) and a simulated owner (harness/callers.py). Each leg's audio
is carried into the other in real time, 20 ms at a time, the way a phone line would: what a leg sends faster
than real time waits in a queue, and a `clear` from the bridge drops that queue.

    uv run python -m voicelab.harness.simulate all --note "what changed"
    uv run python -m voicelab.harness.simulate quick_yes talks_over

Measured per run, on the harness's own clock (one tick = 20 ms):
- first audio: seconds from pickup to the assistant's first sound
- spoke over: times the assistant started talking while the owner was talking or pausing mid-answer, plus
  times it kept talking more than 1.5 s after the owner started
- cut own: times the bridge dropped the assistant's sentence in the middle (a `clear` with audio still queued)
- gap: seconds from the owner's last word to the assistant's first, median and worst
- recorded: what the tool wrote, against what the owner really answered
"""

from __future__ import annotations

import argparse
import asyncio
import audioop
import base64
import contextlib
import json
import re
import statistics
import time
import uuid
import wave
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from websockets.asyncio.client import connect as ws_connect

from voicelab.audio import GEMINI_IN_RATE, GEMINI_OUT_RATE, InboundAudio
from voicelab.harness.callers import OWNERS, SIM_PREFIX, Owner

FRAME_MS = 20
FRAME_S = FRAME_MS / 1000.0
FRAME_BYTES = GEMINI_IN_RATE * 2 * FRAME_MS // 1000
SILENCE = bytes(FRAME_BYTES)
SPEECH_RMS = 300
LOW_RMS = 150
MERGE_FRAMES = 15
MIN_SEGMENT_FRAMES = 5
DEAF_S = 4.0

HERE = Path(__file__).resolve().parents[3]
CARDS = HERE / "cards"
TESTS = HERE / "TESTS.md"


@dataclass
class Leg:
    name: str
    ws: Any
    pending: bytearray = field(default_factory=bytearray)
    closed: bool = False
    hangup: bool = False
    cuts: int = 0
    sent: bytearray = field(default_factory=bytearray)


@dataclass
class Line:
    """The harness's clock: one entry per 20 ms tick."""

    assistant: list[bool] = field(default_factory=list)
    owner: list[bool] = field(default_factory=list)
    held: list[bool] = field(default_factory=list)


def _url(base: str, tenant: str) -> str:
    return f"{base}/ws?{urlencode({'carrier': 'browser', 'tenant': tenant})}"


def _start_frame(call_id: str) -> str:
    fmt = {"encoding": "l16", "byte_order": "little", "sample_rate": GEMINI_IN_RATE, "channels": 1}
    return json.dumps({"event": "start", "start": {"call_id": call_id, "media_format": fmt}})


def _media(frame: bytes) -> str:
    payload = base64.b64encode(frame).decode("ascii")
    return json.dumps({"event": "media", "media": {"track": "inbound", "payload": payload}})


async def _reader(leg: Leg, other: Leg | None, stop: asyncio.Event) -> None:
    """What this leg says goes into the other leg's queue at 16 kHz. A `clear` drops what is still queued."""
    down = InboundAudio("l16le", GEMINI_OUT_RATE, dst_rate=GEMINI_IN_RATE)
    sink = other.pending if other is not None else bytearray()
    try:
        async for raw in leg.ws:
            try:
                frame = json.loads(raw)
            except ValueError:
                continue
            event = frame.get("event")
            if event == "media":
                payload = base64.b64decode((frame.get("media") or {}).get("payload") or "")
                pcm = down.process(payload) if payload else b""
                if pcm:
                    sink.extend(pcm)
            elif event == "clear":
                if len(sink) >= FRAME_BYTES * 5:
                    leg.cuts += 1
                sink.clear()
            elif event == "hangup":
                leg.hangup = True
    except Exception:
        pass
    finally:
        leg.closed = True
        stop.set()


def _take(leg: Leg) -> bytes:
    if len(leg.pending) >= FRAME_BYTES:
        frame = bytes(leg.pending[:FRAME_BYTES])
        del leg.pending[:FRAME_BYTES]
        return frame
    return SILENCE


def _peek_rms(leg: Leg) -> int:
    if len(leg.pending) >= FRAME_BYTES:
        return audioop.rms(bytes(leg.pending[:FRAME_BYTES]), 2)
    return 0


async def _line(assistant: Leg, owner: Leg | None, who: Owner, line: Line, stop: asyncio.Event) -> None:
    """One tick every 20 ms: each leg hears 20 ms of the other, or silence."""
    next_at = time.monotonic()
    hold = 0
    quiet = 1000
    burst_speech = 0
    paused = False
    thought = bool(who.pickup)
    assistant_speech = 0
    deaf_left = int(DEAF_S / FRAME_S) if who.talk_over_after_s else 0
    while not stop.is_set() and not assistant.closed:
        # Owner -> assistant, with the pauses a model cannot make by itself.
        to_assistant = SILENCE
        if hold > 0:
            hold -= 1
        else:
            rms = _peek_rms(assistant)
            if rms > SPEECH_RMS and quiet >= 50:
                burst_speech = 0
                paused = False
                if who.think_s and not thought:
                    thought = True
                    hold = int(who.think_s / FRAME_S)
            more = len(assistant.pending) >= FRAME_BYTES * 15
            if hold == 0 and who.pause_s and not paused and burst_speech >= 60 and rms < LOW_RMS and more:
                paused = True
                hold = int(who.pause_s / FRAME_S)
            if hold == 0:
                to_assistant = _take(assistant)
        owner_speaks = audioop.rms(to_assistant, 2) > SPEECH_RMS
        if owner_speaks:
            burst_speech += 1
            quiet = 0
            thought = False
        else:
            quiet += 1
        # Assistant -> owner. In the talk-over test the owner goes deaf for a moment and so starts talking.
        true_frame = _take(owner) if owner is not None else SILENCE
        assistant_speaks = audioop.rms(true_frame, 2) > SPEECH_RMS
        if assistant_speaks:
            assistant_speech += 1
        to_owner = true_frame
        if who.talk_over_after_s and assistant_speech >= who.talk_over_after_s / FRAME_S and deaf_left > 0:
            deaf_left -= 1
            to_owner = SILENCE
        line.assistant.append(assistant_speaks)
        line.owner.append(owner_speaks)
        line.held.append(hold > 0)
        try:
            await assistant.ws.send(_media(to_assistant))
            assistant.sent.extend(to_assistant)
            if owner is not None and not owner.closed:
                await owner.ws.send(_media(to_owner))
                owner.sent.extend(true_frame)
        except Exception:
            return
        next_at += FRAME_S
        delay = next_at - time.monotonic()
        if delay > 0:
            await asyncio.sleep(delay)
        else:
            next_at = time.monotonic()


class _Sink(Leg):
    """Stands in for the owner's leg when nobody is on the line: keeps the assistant's audio for the clock."""


def segments(flags: list[bool]) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    start = last = None
    for i, on in enumerate(flags):
        if not on:
            continue
        if start is None:
            start = last = i
        elif i - last > MERGE_FRAMES:
            out.append((start, last + 1))
            start = last = i
        else:
            last = i
    if start is not None and last is not None:
        out.append((start, last + 1))
    return [(a, b) for a, b in out if b - a >= MIN_SEGMENT_FRAMES]


def measure(line: Line) -> dict[str, Any]:
    a_segs = segments(line.assistant)
    o_segs = segments(line.owner)
    spoke_over = 0
    for a_start, _a_end in a_segs:
        over_speech = any(o_start + 10 <= a_start < o_end - 5 for o_start, o_end in o_segs)
        in_pause = a_start < len(line.held) and line.held[a_start] and any(o_end <= a_start for _s, o_end in o_segs)
        if over_speech or in_pause:
            spoke_over += 1
    for o_start, o_end in o_segs:
        for a_start, a_end in a_segs:
            if a_start < o_start < a_end and min(a_end, o_end) - o_start > 75:
                spoke_over += 1
    gaps: list[float] = []
    for o_start, o_end in o_segs:
        if o_end - o_start < 15:
            continue
        nxt = next((a for a in a_segs if a[0] >= o_end - 5), None)
        if nxt is None:
            continue
        if any(o_end <= s < nxt[0] for s, _e in o_segs):
            continue
        gaps.append(round(max(0, nxt[0] - o_end) * FRAME_S, 2))
    hello_end = o_segs[0][1] * FRAME_S if o_segs and (not a_segs or o_segs[0][0] < a_segs[0][0]) else 0.0
    return {
        "first_audio_s": round(a_segs[0][0] * FRAME_S, 2) if a_segs else None,
        "assistant_audio_s": round(sum(b - a for a, b in a_segs) * FRAME_S, 1),
        "pickup_words_end_s": round(hello_end, 2),
        "spoke_over": spoke_over,
        "gaps_s": gaps,
        "gap_median_s": round(statistics.median(gaps), 2) if gaps else None,
        "gap_max_s": max(gaps) if gaps else None,
        "timeline": {
            "assistant": [(round(a * FRAME_S, 1), round(b * FRAME_S, 1)) for a, b in a_segs],
            "owner": [(round(a * FRAME_S, 1), round(b * FRAME_S, 1)) for a, b in o_segs],
            "owner_paused": [(round(a * FRAME_S, 1), round(b * FRAME_S, 1)) for a, b in segments(line.held)],
        },
    }


def _card(call_id: str) -> dict[str, Any] | None:
    for path in sorted(CARDS.glob(f"*{call_id[:40]}.json"), reverse=True):
        with contextlib.suppress(Exception):
            return json.loads(path.read_text(encoding="utf-8"))
    return None


def _pace(call_id: str) -> float | None:
    """Words the model said divided by the seconds of audio it made for them, both from the call's trace."""
    words = 0
    ms = 0.0
    for path in CARDS.glob(f"*{call_id[:40]}.trace.jsonl"):
        for raw in path.read_text(encoding="utf-8").splitlines():
            with contextlib.suppress(ValueError):
                e = json.loads(raw)
                if e.get("k") == "model.transcript.out" and "<" not in str(e.get("text")):
                    words += len(re.findall(r"[\w']+", str(e.get("text") or "")))
                elif e.get("k") == "audio" and e.get("s") == "model.out":
                    ms += float(e.get("ms") or 0.0)
    return round(words / (ms / 1000.0), 1) if ms > 2000 and words else None


def _recording(run_id: str, assistant: Leg, owner: Leg | None) -> str | None:
    """Both voices on one clock: left = what the assistant heard, right = what the assistant said."""
    if owner is None or not assistant.sent:
        return None
    n = min(len(assistant.sent), len(owner.sent)) // 2 * 2
    left, right = bytes(assistant.sent[:n]), bytes(owner.sent[:n])
    stereo = audioop.add(audioop.tostereo(left, 2, 1, 0), audioop.tostereo(right, 2, 0, 1), 2)
    path = CARDS / f"sim-{run_id}.wav"
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(GEMINI_IN_RATE)
        out.writeframes(stereo)
    return path.name


async def run(base: str, who: Owner) -> dict[str, Any]:
    run_id = f"{time.strftime('%H%M%S', time.gmtime())}-{uuid.uuid4().hex[:4]}"
    booking_id = f"sim-{run_id}"
    line = Line()
    stop = asyncio.Event()
    error: str | None = None
    t0 = time.monotonic()
    assistant = owner = None
    try:
        a_ws = await ws_connect(_url(base, f"findland:{booking_id}"), max_size=None)
        assistant = Leg("assistant", a_ws)
        tasks = []
        if who.silent:
            owner = _Sink("nobody", None)
            owner.closed = True
        else:
            o_ws = await ws_connect(_url(base, f"{SIM_PREFIX}{who.id}"), max_size=None)
            owner = Leg("owner", o_ws)
            await o_ws.send(_start_frame(f"{booking_id}-owner"))
            tasks.append(asyncio.create_task(_reader(owner, assistant, stop)))
            if who.pickup:
                # A person says hello as they pick up: the line opens when the owner's first word is ready.
                ready = time.monotonic() + 6.0
                while time.monotonic() < ready and len(assistant.pending) < FRAME_BYTES:
                    await asyncio.sleep(0.01)
        await a_ws.send(_start_frame(booking_id))
        tasks.append(asyncio.create_task(_reader(assistant, owner, stop)))
        tasks.append(asyncio.create_task(_line(assistant, owner, who, line, stop)))
        try:
            await asyncio.wait_for(stop.wait(), timeout=who.max_duration_s)
        except TimeoutError:
            error = f"no leg ended within {who.max_duration_s:.0f} s"
        for leg in (assistant, owner):
            if leg.ws is not None and not leg.closed:
                with contextlib.suppress(Exception):
                    await leg.ws.send(json.dumps({"event": "stop", "stop": {"reason": "simulation over"}}))
        deadline = time.monotonic() + 6.0
        while time.monotonic() < deadline and not assistant.closed:
            await asyncio.sleep(0.05)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        for leg in (assistant, owner):
            if leg.ws is not None:
                with contextlib.suppress(Exception):
                    await leg.ws.close()
    except Exception as exc:
        error = f"{type(exc).__name__}: {exc}"
    await asyncio.sleep(1.0)
    card = _card(booking_id) or {}
    report = card.get("tenant_report") or {}
    answer = report.get("answer") or {}
    outcome = report.get("outcome")
    m = measure(line)
    right = outcome == who.expect
    if right and who.expect_other_time:
        right = str(answer.get("otherTime", "")).startswith(who.expect_other_time)
    first = m["first_audio_s"]
    first_ok = first is not None and first <= max(1.8, m["pickup_words_end_s"] + 1.0)
    cut_allowed = 1 if who.talk_over_after_s else 0
    over_allowed = 0
    gap_ok = m["gap_median_s"] is None or (m["gap_median_s"] <= 1.5 and m["gap_max_s"] <= 2.5)
    problems = [
        text
        for bad, text in (
            (error is not None, error or ""),
            (not right, f"recorded {outcome}, expected {who.expect}"),
            (m["spoke_over"] > over_allowed, f"spoke over the owner {m['spoke_over']}x"),
            (assistant is not None and assistant.cuts > cut_allowed, "cut its own sentence"),
            (not first_ok, f"first audio {first}s"),
            (not gap_ok, f"slow replies (median {m['gap_median_s']}s, worst {m['gap_max_s']}s)"),
            (bool(card.get("hangs")), f"{card.get('hangs')} hang(s)"),
            (bool(card.get("errors")), f"errors: {card.get('errors')}"),
        )
        if bad
    ]
    said = [str(t.get("text") or "") for t in card.get("transcript") or [] if t.get("role") == "assistant"]
    counts = [len(re.findall(r"[\w']+", t)) for t in said if "<no" not in t]
    wps = _pace(booking_id)
    opening_words = counts[0] if counts else None
    longest = max(counts) if counts else None
    problems += [
        text
        for bad, text in (
            (wps is not None and wps >= 2.9, f"speaks {wps} words/s"),
            (opening_words is not None and opening_words > 40, f"opening of {opening_words} words"),
            (longest is not None and longest > 40, f"a turn of {longest} words"),
        )
        if bad
    ]
    result = {
        "run": run_id,
        "words_per_s": wps,
        "opening_words": opening_words,
        "longest_turn_words": longest,
        "at": time.strftime("%H:%M", time.gmtime()),
        "scenario": who.id,
        "model": card.get("model"),
        "seconds": round(time.monotonic() - t0, 1),
        **m,
        "cut_own": assistant.cuts if assistant is not None else None,
        "recorded": outcome if not answer.get("otherTime") else f"{outcome} {answer['otherTime'][:16]}",
        "expected": who.expect,
        "ended": card.get("hangup"),
        "clean": not problems,
        "problems": problems,
        "transcript": [f"{t.get('role')}: {t.get('text')}" for t in card.get("transcript") or []],
        "recording": _recording(run_id, assistant, owner) if assistant is not None else None,
    }
    CARDS.mkdir(parents=True, exist_ok=True)
    (CARDS / f"sim-{run_id}.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    return result


def row(r: dict[str, Any], note: str) -> str:
    gap = "-" if r["gap_median_s"] is None else f"{r['gap_median_s']} / {r['gap_max_s']}"
    verdict = "clean" if r["clean"] else "; ".join(r["problems"])
    return (
        f"| {r['at']} | {note} | {r['scenario']} | {r['model']} | {r['first_audio_s']} | {r['spoke_over']} "
        f"| {r['cut_own']} | {gap} | {r['words_per_s']} | {r['opening_words']} / {r['longest_turn_words']} "
        f"| {r['recorded']} (want {r['expected']}) | {verdict} |"
    )


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("scenarios", nargs="*", default=["all"])
    parser.add_argument("--base", default="ws://127.0.0.1:8789")
    parser.add_argument("--note", default="")
    parser.add_argument("--no-table", action="store_true")
    parser.add_argument("--together", action="store_true", help="run the owners at the same time")
    args = parser.parse_args()
    six = ["quick_yes", "slow_thinker", "talks_over", "other_time", "rambling", "silence", "realistic"]
    names = six if args.scenarios == ["all"] else args.scenarios
    clean = 0
    results = await asyncio.gather(*(run(args.base, OWNERS[name]) for name in names)) if args.together else None
    for i, name in enumerate(names):
        r = results[i] if results else await run(args.base, OWNERS[name])
        clean += r["clean"]
        line = row(r, args.note)
        print(line)
        for text in r["transcript"]:
            print(f"    {text}")
        if not args.no_table and TESTS.exists():
            with TESTS.open("a", encoding="utf-8") as out:
                out.write(line + "\n")
    print(f"{clean} of {len(names)} clean")
    return 0 if clean == len(names) else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
