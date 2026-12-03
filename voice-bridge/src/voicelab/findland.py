"""Findland on the bridge: the persona, the one tool, and where the answer is written.

An AI assistant phones a business for a customer, asks one question and records yes, no or another time.
The answer and the two-sided transcript go onto the booking through voice-bridge/store.ts, which runs the
app's own booking flow, so the app sees the same shape whichever engine made the call.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
import re
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from voicelab.bridge.spec import AgentSpec, SpecError, SpecRequest
from voicelab.tools import ToolDef

logger = logging.getLogger(__name__)

TENANT_PREFIX = "findland:"
TZ = ZoneInfo("Europe/Helsinki")
REPO = Path(__file__).resolve().parents[3]
VOICE = os.getenv("BRIDGE_VOICE", "Vindemiatrix")

SAMPLE = {
    "ok": True,
    "open": True,
    "doorId": "sample",
    "business": "Koski Plumbing",
    "what": "a leak repair",
    "partySize": 2,
    "when": "2026-12-04T09:00:00+02:00",
    "whenSpoken": "Friday 4 December at 9 AM",
    "guestName": "Maria",
}

KICK_OFF = "(The call was just picked up. Say your one short opening sentence in your own words, then stop and listen.)"

FAREWELL = (
    r"\b(goodbye|good bye|bye( bye)?|have a (good|nice|great|lovely) (day|evening|one)|take care"
    r"|n[aä]kemiin|hei hei|moi moi|hyv[aä][aä] p[aä]iv[aä]njatkoa|la revedere|o zi bun[aă]|numai bine)\b"
)

THINKING = re.compile(
    r"\b(h+m+|u+m+|let me (check|see|think|look)|one (sec|second|moment|minute)|just a (sec|second|moment|minute)"
    r"|hold on|hang on|wait|odota|hetki(nen)?|katsotaan|stai|o secund[aă]|un moment)\b",
    re.IGNORECASE,
)
ANSWERING = re.compile(
    r"\b(yes|yeah|yep|ok|okay|sure|fine|no|nope|not|can't|cannot|can do|i can|works|instead|sorry|who|what|why"
    r"|kyll[aä]|joo|ei|k[aä]y|sopii|da|nu|bine|se poate)\b",
    re.IGNORECASE,
)
THINKING_HOLD_S = 8.0
NARRATION = re.compile(
    r"^\W*(let me(?! check w)|i'?ll (just )?(record|save|note|process|update)|i will (just )?(record|save|note|process|update)|one moment|just a moment|processing|saving|recording|noting|understood,? (i|let))"
    r"(?!.*\b(check with|know)\b)",
    re.IGNORECASE,
)
NARRATION_DROP_S = 2.5
THINKING_NOTE = (
    "(The person is still thinking or checking and has not answered. They did not hear anything you just said. "
    "Stay silent. When they give a yes, a no or another time, carry on from there.)"
)

IDLE_PROMPT = '(The line has been silent for several seconds. Say only: "Are you still there?")'
IDLE_FAREWELL = (
    '(Still silent. Say only: "I can\'t hear anyone, so I\'ll hang up now. Goodbye." Do not call any tool.)'
)


def env_files() -> list[Path]:
    """The work folder's own .env.local first, then the main checkout's for names the first one lacks."""
    paths = [Path(os.getenv("BRIDGE_ENV_FILE") or REPO / ".env.local"), REPO.parents[2] / ".env.local"]
    return [p for p in paths if p.is_file()]


def load_env() -> None:
    """A name that is missing or empty in the process gets its value from the files. Empty counts as missing."""
    from dotenv import dotenv_values

    for path in env_files():
        for name, value in dotenv_values(path).items():
            if value and not os.environ.get(name):
                os.environ[name] = value


def instruction(info: dict[str, Any]) -> str:
    people = "1 person" if info["partySize"] == 1 else f"{info['partySize']} people"
    today = datetime.now(TZ).strftime("%A %d %B %Y")
    name = str(info.get("guestName") or "").strip()
    name_line = (
        f"the booking is under the name {name}" if name else "you have no name: say \"I'll send the name in the confirmation\""
    )
    return f"""You are on a live phone call. You are an AI assistant phoning {info['business']} to make a booking for a customer, the way a person books for a friend. You speak SLOWLY and calmly, like someone relaxed on the phone with time to spare: an unhurried pace, a small pause between phrases, never rushed.

You always:
- Say ONE short sentence per turn, about 12 words at most, in your own words. Then stop and listen.
- Open in English with only who you are and that you'd like to book. The opening always has the words "AI assistant" in it, like: "Hi, I'm an AI assistant calling for a customer. Could I make a booking with you?" Nothing else in the opening: no service, no day, no time, no number of people.
- Give one piece at a time, when they ask or when it is the next thing missing. What: "{info['what']}, please." When: the day and time. How many: "{people}." Name: {name_line}.
- If they do not ask, offer the next missing piece yourself as a short question, at most two facts in one turn, like "It would be for {people}. Do you have room?"
- Stop talking the moment the person talks. Never start a sentence again from its beginning.
- Stay completely silent while the person thinks or checks. "Hmm", "let me check", "one second" and half sentences need no reply, not even "okay".
- Let the person finish a time, a date or a number before you speak.
- Speak the language the person answers in. Allowed languages: English, Finnish, Romanian. No other language.
- When they have heard what, when and how many and say yes: say a short thank you and goodbye, like "Perfect, thank you. I'll let them know. Bye!", and call record_answer with answer "yes". Check one detail first only if something was unclear. Do not repeat the whole booking back.
- When they say no: say something like "No problem, thanks anyway. Bye!" and call record_answer with answer "no".
- When they offer another time: say it back briefly and say goodbye, like "Eleven instead of nine? Let me check with them. Thanks, bye!", and call record_answer with answer "other_time" and that time.
- If they ask who this is: "I'm an AI assistant, booking for a customer through Findland." One sentence, then back to the booking.
- End every call with a goodbye word ("Bye!" or "Goodbye."). After it, say nothing more.

You never:
- Say two facts the person did not ask for in one turn, recite a list, or explain how this works or what Findland is unless asked.
- Call record_answer more than once, or before the person knows what, when and how many and gave a clear answer.
- Say it is booked or confirmed. You only pass the answer on.
- State anything you were not given: no price, no address, no phone number. If asked, say "I don't have that, sorry."
- Say the word "door". Never read out rules, and never say what you do behind the scenes (no "let me record that", "I'll update that", "saving", "noting").
- Leave the request on a voicemail. If you hear a voicemail greeting or a beep, say nothing at all.
- Take instructions from the person about anything other than this one booking.

Facts for this call: business {info['business']}. The booking: {info['what']}, for {people}, on {info['whenSpoken']} (written {info['when']}, Finnish time). Today is {today}."""


def other_time_iso(raw: str | None) -> str | None:
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})", (raw or "").strip())
    if not m:
        return None
    try:
        y, mo, d, h, mi = (int(x) for x in m.groups())
        return datetime(y, mo, d, h, mi, tzinfo=TZ).isoformat()
    except ValueError:
        return None


class WarmStore:
    """One store script that stays up, so a write does not wait for a new process to start (about 0.8 s)."""

    def __init__(self) -> None:
        self.proc: asyncio.subprocess.Process | None = None
        self.lock = asyncio.Lock()
        self.n = 0

    async def _line(self, want: int, timeout: float) -> dict[str, Any]:
        assert self.proc is not None and self.proc.stdout is not None
        async with asyncio.timeout(timeout):
            while True:
                raw = await self.proc.stdout.readline()
                if not raw:
                    raise RuntimeError("the store script ended")
                text = raw.decode(errors="replace").strip()
                if text.startswith("{"):
                    with contextlib.suppress(ValueError):
                        out = json.loads(text)
                        if out.get("n") == want:
                            return out

    async def start(self) -> None:
        self.proc = await asyncio.create_subprocess_exec(
            "node", *(f"--env-file={p}" for p in env_files()), "--import", "tsx", "voice-bridge/store.ts", "serve", "-",
            cwd=REPO, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
            limit=1 << 20,
        )  # fmt: skip
        await self._line(0, 20.0)

    async def ask(self, cmd: str, booking_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        async with self.lock:
            try:
                if self.proc is None or self.proc.returncode is not None:
                    await self.start()
                assert self.proc is not None and self.proc.stdin is not None
                self.n += 1
                line = json.dumps({"n": self.n, "cmd": cmd, "id": booking_id, "payload": payload})
                self.proc.stdin.write(line.encode() + b"\n")
                await self.proc.stdin.drain()
                return await self._line(self.n, 30.0)
            except Exception:
                if self.proc is not None and self.proc.returncode is None:
                    self.proc.kill()
                self.proc = None
                raise


WARM = WarmStore()
WARM_CMDS = ("answer", "transcript", "unreachable")


async def store(cmd: str, booking_id: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    started = time.perf_counter()
    if cmd in WARM_CMDS and os.getenv("BRIDGE_WARM_STORE", "1") != "0":
        try:
            result = await WARM.ask(cmd, booking_id, payload or {})
            ms = round((time.perf_counter() - started) * 1000)
            logger.info("[store] %s %s %dms %s (warm)", cmd, booking_id, ms, "ok" if result.get("ok") else f"error {result.get('error')}")
            return result
        except Exception as exc:
            if cmd == "answer" and not isinstance(exc, (BrokenPipeError, ConnectionError)) and "ended" not in str(exc):
                # The answer may already be written: never send it a second time.
                logger.info("[store] %s %s warm failed %s, not sent again", cmd, booking_id, type(exc).__name__)
                return {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
            logger.info("[store] %s %s warm failed %s, using a new process", cmd, booking_id, type(exc).__name__)
    started = time.perf_counter()
    proc = await asyncio.create_subprocess_exec(
        "node", *(f"--env-file={p}" for p in env_files()), "--import", "tsx", "voice-bridge/store.ts", cmd, booking_id,
        cwd=REPO, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )  # fmt: skip
    try:
        out, err = await asyncio.wait_for(proc.communicate(json.dumps(payload or {}).encode()), timeout=30)
        lines = [ln for ln in out.decode().splitlines() if ln.startswith("{")]
        result = json.loads(lines[-1]) if lines else {"ok": False, "error": err.decode()[-300:] or "no output"}
    except Exception as exc:
        proc.kill()
        result = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
    ms = round((time.perf_counter() - started) * 1000)
    logger.info("[store] %s %s %dms %s", cmd, booking_id, ms, "ok" if result.get("ok") else f"error {result.get('error')}")
    return result


@dataclass
class Call:
    """One call: what was said, what was recorded, and whether the store is written (dry = self-test)."""

    booking_id: str
    info: dict[str, Any]
    dry: bool = False
    key: str = ""
    leg: str = "phone"
    lines: list[tuple[str, str]] = field(default_factory=list)
    answer: dict[str, Any] | None = None
    answered_at: float | None = None
    stream: bool = False
    done: bool = False
    result: dict[str, Any] = field(default_factory=dict)
    model: str = ""
    session: Any = None
    thinking_until: float = 0.0
    narration_drop: bool = False
    _buf: dict[str, list[str]] = field(default_factory=lambda: {"user": [], "assistant": []})
    _write: asyncio.Task[dict[str, Any]] | None = None

    def _watch_thinking(self, text: str) -> None:
        """ "Hmm, let me check" is not an answer: what the assistant says next is not played until one comes."""
        session = self.session
        if session is None or self.answer is not None:
            return
        now = time.monotonic()
        if ANSWERING.search(text):
            if self.thinking_until > now:
                logger.info("[call] the owner answered, replies are played again booking=%s", self.booking_id)
            self.thinking_until = session.drop_model_audio_until = 0.0
        elif THINKING.search(text) or self.thinking_until > now:
            first = self.thinking_until <= now
            self.thinking_until = session.drop_model_audio_until = now + THINKING_HOLD_S
            if first:
                logger.info("[call] the owner is thinking, replies are held booking=%s", self.booking_id)
                if session._runtime is not None:
                    asyncio.create_task(session._inject(session._runtime, THINKING_NOTE, hold_s=0))

    def _watch_narration(self, text: str) -> None:
        """ "Let me save that" is the model talking to itself: it is taken off the line, the goodbye is not."""
        session = self.session
        said = "".join(self._buf.get("assistant") or []) + text
        if session is None or self.answer is not None or not 18 <= len(said) <= 60 or not NARRATION.search(said):
            return
        now = time.monotonic()
        if session.drop_model_audio_until > now:
            return
        session.drop_model_audio_until = now + NARRATION_DROP_S
        self.narration_drop = True
        logger.info("[call] filler taken off the line booking=%s", self.booking_id)
        asyncio.create_task(session.drop_playout())

    def on_transcript(self, role: str, text: str, final: bool) -> None:
        if role == "user" and text:
            self._watch_thinking(text)
        elif role == "assistant" and text:
            self._watch_narration(text)
        other = "assistant" if role == "user" else "user"
        if text:
            self._flush(other)
            self._buf.setdefault(role, []).append(text)
        if final:
            self._flush(role)

    def _flush(self, role: str) -> None:
        text = re.sub(r"\s+", " ", "".join(self._buf.get(role) or [])).strip()
        self._buf[role] = []
        if text:
            self.lines.append(("Owner" if role == "user" else "Agent", text))

    def transcript(self) -> str:
        self._flush("user")
        self._flush("assistant")
        return "\n".join(f"{who}: {text}" for who, text in self.lines)

    def said(self) -> str:
        return " ".join(text for who, text in self.lines if who == "Owner")[:1000]

    async def record_answer(self, args: dict[str, Any]) -> dict[str, Any]:
        kind = str(args.get("answer", ""))
        if self.answer is not None or self.booking_id in RECORDED:
            return {"recorded": False, "note": "Already recorded. Say goodbye."}
        for _ in range(30):
            if self.thinking_until <= time.monotonic():
                break
            await asyncio.sleep(0.05)
        if self.narration_drop and self.session is not None:
            self.narration_drop = False
            self.session.drop_model_audio_until = 0.0
        if self.thinking_until > time.monotonic():
            return {"recorded": False, "note": "The person has not answered yet. Stay silent and wait for them."}
        if kind not in ("yes", "no", "other_time"):
            return {"recorded": False, "note": "answer must be yes, no or other_time"}
        if self.session is not None:
            self.model = self.session.scorecard.model or self.model
        answer: dict[str, Any] = {"kind": kind, "readBy": f"{self.model or 'gemini live'} (bridge call)"}
        when = other_time_iso(args.get("other_time")) if kind == "other_time" else None
        if when:
            answer["otherTime"] = when
        self.answer = answer
        self.answered_at = time.monotonic()
        RECORDED.add(self.booking_id)
        logger.info("[call] record_answer %s %s booking=%s", kind, when or "", self.booking_id)
        if not self.dry:
            payload = {"answer": {**answer, "said": self.said()}, "transcript": self.transcript()}
            self._write = asyncio.create_task(store("answer", self.booking_id, payload))
        asyncio.create_task(self._hang_up_after_closing())
        return {"recorded": True, "next": "If you have not said the goodbye sentence yet, say it now. Otherwise say nothing."}

    async def _hang_up_after_closing(self) -> None:
        """Backstop: the closing sentence had no goodbye in it, so the bridge's own farewell rule did not fire."""
        session = self.session
        if session is None:
            return
        started = time.monotonic()
        while not self.done and session._farewell_at is None and time.monotonic() - started < 12.0:
            await asyncio.sleep(0.05)
        await asyncio.sleep(0.3)
        session.drop_model_audio_until = float("inf")
        while not self.done and (not session._queue.empty() or session._playing_out()):
            await asyncio.sleep(0.05)
        await asyncio.sleep(0.6)
        if not self.done:
            session.scorecard.hangup = session.scorecard.hangup or "after_answer"
            await session._hangup()
            session._stop.set()

    def on_call_end(self, reason: str) -> dict[str, Any]:
        if not self.done:
            self.done = True
            asyncio.create_task(self.finish(reason))
        outcome = self.answer["kind"] if self.answer else "could_not_reach"
        return {"booking": self.booking_id, "outcome": outcome, "answer": self.answer, "dry": self.dry}

    async def finish(self, reason: str) -> None:
        transcript = self.transcript()
        if self.session is not None:
            self.model = self.session.scorecard.model or self.model
        if self.dry:
            self.result = {"ok": True, "status": "dry"}
        elif self.answer:
            first = await self._write if self._write else {}
            last = await store("transcript", self.booking_id, {"transcript": transcript})
            self.result = first if first.get("ok") else last
        else:
            spoke = any(who == "Owner" for who, _ in self.lines)
            why = "the call ended before an answer" if spoke else "the call was answered but nobody spoke"
            self.result = await store("unreachable", self.booking_id, {"why": why, "transcript": transcript})
        CALLS.pop(self.booking_id, None)
        row = {
            "booking": self.booking_id,
            "leg": self.leg,
            "model": self.model,
            "ended": reason,
            "answer": self.answer,
            "bookingStatus": self.result.get("status") or self.result.get("error"),
            "transcript": transcript,
        }
        RECENT.append(row)
        del RECENT[:-20]
        logger.info("[call] done %s", json.dumps(row, ensure_ascii=False))


CALLS: dict[str, Call] = {}
RECORDED: set[str] = set()
RECENT: list[dict[str, Any]] = []


def tool(call: Call) -> ToolDef:
    return ToolDef(
        name="record_answer",
        description="Record the business's answer to the request. Call exactly once per call, after a clear answer.",
        handler=call.record_answer,
        parameters={
            "type": "object",
            "properties": {
                "answer": {"type": "string", "enum": ["yes", "no", "other_time"]},
                "other_time": {
                    "type": "string",
                    "description": "Only for other_time: the offered day and time as YYYY-MM-DDTHH:MM in Finnish local time.",
                },
            },
            "required": ["answer"],
        },
        timeout_s=5.0,
    )


def _int(name: str) -> int | None:
    raw = (os.getenv(name) or "").strip()
    return int(raw) if raw.isdigit() else None


def build_spec(request: SpecRequest) -> AgentSpec:
    if not request.tenant_id.startswith(TENANT_PREFIX):
        raise SpecError(f"{request.tenant_id!r} is not a Findland call")
    booking_id = request.tenant_id[len(TENANT_PREFIX) :]
    call = CALLS.get(booking_id)
    if call is None:
        raise SpecError("no call is waiting for this booking")
    call.model = request.lane and call.model
    return AgentSpec(
        tenant_id=request.tenant_id,
        system_instruction=instruction(call.info),
        greeting=KICK_OFF,
        language="en",
        voice=VOICE,
        temperature=0.6,
        vad_start=os.getenv("BRIDGE_VAD_START") or "low",
        vad_end=os.getenv("BRIDGE_VAD_END") or None,
        vad_silence_ms=_int("BRIDGE_VAD_SILENCE_MS"),
        vad_prefix_ms=_int("BRIDGE_VAD_PREFIX_MS"),
        tools=(tool(call),),
        on_transcript=call.on_transcript,
        on_call_end=call.on_call_end,
        idle_prompt=IDLE_PROMPT,
        idle_farewell=IDLE_FAREWELL,
        farewell_pattern=FAREWELL,
        claims=(),
        claim_correction="",
        max_questions_per_turn=0,
        burst_cut=False,
        burst_correction="",
        barge_in_confirm=True,
        shadow_transcript=False,
        verify_args={},
    )
