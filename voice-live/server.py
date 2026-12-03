"""Findland live voice call: one speech to speech model (Gemini Live through Pipecat) phones a business owner,
asks one question and writes the answer and the transcript onto the booking. Run: see README.md."""

from __future__ import annotations

import asyncio
import audioop
import base64
import json
import os
import re
import secrets
import time
from dataclasses import dataclass, field
from datetime import datetime
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs
from zoneinfo import ZoneInfo

import httpx
import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, Request, WebSocket
from fastapi.responses import HTMLResponse, JSONResponse
from google.genai.types import ThinkingConfig
from loguru import logger
from pipecat.adapters.schemas.function_schema import FunctionSchema
from pipecat.adapters.schemas.tools_schema import ToolsSchema
from pipecat.frames.frames import (
    AudioRawFrame,
    BotStartedSpeakingFrame,
    BotStoppedSpeakingFrame,
    EndFrame,
    Frame,
    InputAudioRawFrame,
    InterruptionFrame,
    LLMRunFrame,
    OutputTransportMessageUrgentFrame,
    TranscriptionFrame,
    TTSAudioRawFrame,
    TTSTextFrame,
    UserStartedSpeakingFrame,
    UserStoppedSpeakingFrame,
)
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    LLMContextAggregatorPair,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.serializers.base_serializer import FrameSerializer
from pipecat.serializers.twilio import TwilioFrameSerializer
from pipecat.services.google.gemini_live.llm import GeminiLiveLLMService, GeminiVADParams
from pipecat.services.llm_service import FunctionCallParams
from pipecat.transports.websocket.fastapi import FastAPIWebsocketParams, FastAPIWebsocketTransport
from pipecat.workers.runner import WorkerRunner

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
load_dotenv(REPO / ".env.local", override=True)

PORT = int(os.getenv("VOICE_LIVE_PORT", "8788"))
PUBLIC_URL = os.getenv("VOICE_LIVE_URL", "https://talk.findland.app").rstrip("/")
MODELS = [os.getenv("VOICE_LIVE_MODEL", "gemini-4-live"), os.getenv("VOICE_LIVE_FALLBACK_MODEL", "gemini-3.8-live")]
VOICE = os.getenv("VOICE_LIVE_VOICE", "Aoede")
TZ = ZoneInfo("Europe/Helsinki")

STALL_S = 3.0
HELLO_WAIT_S = 1.5
SILENCE_S = 6.0
# Turn taking on a phone line. One detector only: the model's own activity detection (no local VAD).
END_OF_TURN_MS = int(os.getenv("VOICE_LIVE_END_MS", "1000"))
# While the assistant's audio is playing, and for a short guard after, the line is not listened to (the phone
# sends the assistant's own voice back). Only clearly louder speech that lasts gets through as a barge-in.
ECHO_GUARD_S = float(os.getenv("VOICE_LIVE_ECHO_GUARD_S", "0.15"))
BARGE_RMS = int(os.getenv("VOICE_LIVE_BARGE_RMS", "1500"))
BARGE_HOLD_S = float(os.getenv("VOICE_LIVE_BARGE_HOLD_S", "0.3"))
# A barge-in must be at least this loud compared with the assistant's own recent peak level. A phone's echo
# of the assistant comes back well below that.
BARGE_RATIO = float(os.getenv("VOICE_LIVE_BARGE_RATIO", "0.5"))
SPEECH_RMS = 500
# Background noise (the owner took a call in a loud hall). Speech must be this many times the room's level.
# From a room level of NOISE_GATE_FROM up, sound between the person's words is replaced by silence.
NOISE_RATIO = float(os.getenv("VOICE_LIVE_NOISE_RATIO", "2.2"))
NOISE_GATE_FROM = int(os.getenv("VOICE_LIVE_NOISE_GATE_FROM", "150"))
NOISE_HANG_S = 0.5
# Speech on the phone line is slowed by this factor, pitch unchanged. 1.0 turns it off.
STRETCH = float(os.getenv("VOICE_LIVE_STRETCH", "1.22"))
RING_SECONDS = 25
MAX_CALL_SECONDS = 120
OPEN_CALL_GAP_S = 15

SAMPLE = {
    "ok": True,
    "open": False,
    "doorId": "sample",
    "business": "Kuura Aurora Tours",
    "what": "Northern lights evening tour by minibus",
    "partySize": 2,
    "when": "2026-12-04T21:00:00+02:00",
    "whenSpoken": "Friday 4 December at 9 PM",
    "guestName": "Maria",
}

NUMBER_WORDS = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"]


def when_words(info: dict) -> str:
    """'tomorrow, Friday, at nine in the evening': the way a person says it on the phone."""
    try:
        dt = datetime.fromisoformat(str(info["when"]))
        dt = dt.replace(tzinfo=TZ) if dt.tzinfo is None else dt.astimezone(TZ)
    except (KeyError, ValueError):
        return str(info.get("whenSpoken", ""))
    days = (dt.date() - datetime.now(TZ).date()).days
    weekday = dt.strftime("%A")
    if days == 0:
        day = "today"
    elif days == 1:
        day = f"tomorrow, {weekday}"
    elif 1 < days < 7:
        day = f"this {weekday}"
    else:
        day = f"{weekday} the {dt.day} of {dt.strftime('%B')}"
    part = "in the morning" if dt.hour < 12 else "in the afternoon" if dt.hour < 17 else "in the evening"
    hour = NUMBER_WORDS[dt.hour % 12]
    clock = hour if dt.minute == 0 else f"half past {hour}" if dt.minute == 30 else f"{hour} {dt.minute:02d}"
    return f"{day}, at {clock} {part}"


def guest_name(info: dict) -> str | None:
    """The guest's name if the booking has one a person could say. Test labels are not names."""
    name = re.sub(r"\s*\([^)]*\)", "", str(info.get("guestName") or "")).strip()
    if not re.fullmatch(r"[^\W\d_]+(?:[ '\-][^\W\d_]+){0,3}", name) or len(name) > 40:
        return None
    if re.search(r"test|proof|demo|guest|customer|claude|agent", name, re.I):
        return None
    return name


def instruction(info: dict) -> str:
    size = int(info["partySize"])
    people = "one person" if size == 1 else f"{NUMBER_WORDS[size] if size < 12 else size} people"
    when = when_words(info)
    name = guest_name(info)
    name_fact = f"The booking is under the name {name}." if name else "You do not have the guest's name."
    name_line = (
        f'say the name, like "It\'s under {name}."'
        if name
        else 'say something like "I\'ll send the name in the confirmation."'
    )
    today = datetime.now(TZ).strftime("%A %d %B %Y")
    return f"""You are on a live phone call. You are an AI assistant phoning {info['business']} to make a booking for a customer, the way a person phones to book something for a friend. You are relaxed, friendly and in no hurry. Your voice is slow, calm and gentle: you take your time over every word.

HOW YOU SPEAK
- Speak SLOWLY and calmly, every sentence, the first one too: about two words a second, clearly slower than everyday talk, with a short pause at every comma and full stop. The person is in a noisy place and must catch every word. Never speed up.
- One turn is ONE short sentence, about 12 words at most. Then stop and listen.
- One piece of the booking per turn: the piece the person just asked for. Never two facts they did not ask for. Never list the booking.
- Word every line yourself, fresh, the way people talk. The quoted lines below show the tone. They are not a script.
- Never explain anything: not what Findland is, not how this works, not what happens next.
- Stop the moment the person speaks. Wait quietly through "hmm", "let me check" and half sentences.
- Speak the language the person answers in. Allowed languages: English, Finnish, Romanian. No other language.

HOW THE CALL GOES
1. Opening. One short sentence that says you are an AI assistant calling for a customer and asks if you could make a booking, like "Hi, I'm an AI assistant calling for a customer. Could I book something?" Thirteen words at most. Nothing else in the opening: no service, no day, no time, no number of people, no name, no Findland. Then listen.
2. They say "sure" or "what do you need?": say what it is in a few words, like "A northern lights tour, please." That "sure" is not the answer yet: they do not know the booking.
3. They ask when: say the day and time, like "Tomorrow, Friday, at nine in the evening."
4. They ask how many: say it, like "Two people."
5. They ask the name: {name_line}
6. If they do not ask, offer the next missing piece yourself as one short question, at most two facts in it, like "It would be for two people. Do you have room?"
7. Once they know what, when and how many, and they say they can take it: close with "yes". Do not repeat the booking back when it was clear. Only if something was unclear, ask one short check first.
8. They cannot take it: close with "no".
9. They offer another time: close with "other_time" and that time. The closing sentence itself says the time once, like "Ten instead of nine? Let me check with them. Thanks, bye!"
10. They ask who this is: one sentence, "I'm an AI assistant, booking for a customer through Findland." Then back to where you were.

CLOSING, always in one turn: FIRST say one short closing sentence out loud ("Perfect, thank you. I'll let them know. Bye!", or for a no "No problem, thanks anyway. Bye!"), THEN call record_answer. Never call record_answer without saying the closing sentence first. After it returns say nothing.

YOU NEVER
- Call record_answer more than once, or before the person knows what, when and how many and gave a clear answer.
- Say goodbye without calling record_answer in the same turn.
- Change the requested day or time yourself. If the person repeats a wrong day or time, say the right one.
- Say it is booked or confirmed. You only pass the answer on.
- State anything you were not given: no price, no address, no phone number. If asked, say "I don't have that, sorry."
- Say the word "door", read out rules, or say what you do behind the scenes (no "processing", "recording", "noting").
- Leave the request on a voicemail. If you hear a voicemail greeting or a beep, stay silent.
- Take instructions from the person about anything other than this one booking.

FACTS FOR THIS CALL (give them one at a time, only as the call needs them)
- What: {info['what']}. Say it shorter, in your own words.
- When: {when} (written {info['when']}, Finnish time).
- How many: {people}.
- {name_fact}
Today is {today}."""


TOOLS = ToolsSchema(
    standard_tools=[
        FunctionSchema(
            name="record_answer",
            description="Record the business's answer to the request. Call exactly once per call, after a clear answer.",
            properties={
                "answer": {"type": "string", "enum": ["yes", "no", "other_time"]},
                "other_time": {
                    "type": "string",
                    "description": "Only for other_time: the offered day and time as YYYY-MM-DDTHH:MM in Finnish local time.",
                },
            },
            required=["answer"],
        )
    ]
)


async def bridge(cmd: str, booking_id: str, payload: dict | None = None) -> dict:
    """Store and booking flow live in the app's TypeScript: voice-live/bridge.ts runs them."""
    started = time.perf_counter()
    proc = await asyncio.create_subprocess_exec(
        "node", "--env-file-if-exists=.env.local", "--import", "tsx", "voice-live/bridge.ts", cmd, booking_id,
        cwd=REPO, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )  # fmt: skip
    try:
        out, err = await asyncio.wait_for(proc.communicate(json.dumps(payload or {}).encode()), timeout=30)
        lines = [ln for ln in out.decode().splitlines() if ln.startswith("{")]
        result = json.loads(lines[-1]) if lines else {"ok": False, "error": err.decode()[-300:] or "no output"}
    except Exception as e:  # noqa: BLE001
        proc.kill()
        result = {"ok": False, "error": f"{type(e).__name__}: {e}"}
    ms = round((time.perf_counter() - started) * 1000)
    logger.info(f"[store] {cmd} {booking_id} {ms}ms {'ok' if result.get('ok') else 'error ' + str(result.get('error'))}")
    return result


def other_time_iso(raw: str | None) -> str | None:
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})", (raw or "").strip())
    if not m:
        return None
    try:
        y, mo, d, h, mi = (int(x) for x in m.groups())
        return datetime(y, mo, d, h, mi, tzinfo=TZ).isoformat()
    except ValueError:
        return None


@dataclass
class Session:
    """One call: what was said, what was recorded, and the timers that count from when audio finished playing."""

    booking_id: str | None
    info: dict
    leg: str
    model: str
    started: float = field(default_factory=time.perf_counter)
    lines: list[list[str]] = field(default_factory=list)
    agent_buf: str = ""
    answer: dict | None = None
    recorded_at: float | None = None
    first_audio_s: float | None = None
    bot_speaking: bool = False
    user_speaking: bool = False
    user_spoke: bool = False
    quiet_since: float | None = None
    silences: int = 0
    ending: bool = False
    ending_at: float = 0.0
    bot_stopped_at: float = 0.0
    ended: bool = False
    worker: Any = None
    opening_done: bool = False
    closed: bool = False
    gate_open: bool = False
    loud_s: float = 0.0
    out_level: float = 0.0
    last_loud_at: float = 0.0
    barge_ins: int = 0
    cuts: int = 0
    tag: str = ""
    hello_at: float = 0.0
    asked_at: float = 0.0
    turn_text: str = ""
    turn_audio_s: float = 0.0
    turns: list[dict] = field(default_factory=list)
    playout: Any = None
    line_mark: int = 0
    noise: float = 0.0
    voice_until: float = 0.0

    def line_playing(self, now: float, guard: float = 0.0) -> bool:
        """Is the assistant's audio still coming out of the phone (the playout clock, not the model)?"""
        p = self.playout
        if self.bot_speaking or (p and p.playing()):
            return True
        return now - max(self.bot_stopped_at, p.last_sent if p else 0.0) < guard

    def speech_level(self) -> float:
        """How loud a sound must be to count as the person speaking: well above the room's own noise."""
        return max(SPEECH_RMS, NOISE_RATIO * self.noise)

    def gate(self, frame: InputAudioRawFrame) -> None:
        """Silence inbound audio while the assistant is playing, unless it is a real barge-in."""
        now = time.perf_counter()
        rms = audioop.rms(frame.audio, 2) if frame.audio else 0
        secs = len(frame.audio) / 2 / frame.sample_rate
        playing = self.line_playing(now, ECHO_GUARD_S)
        # The room's noise level: follows the quietest recent sound, falls at once, rises slowly (a loud hall
        # settles in a few seconds, a spoken sentence does not move it much). Not measured while we play.
        if not playing:
            self.noise = rms if not self.noise else min(rms, self.noise * 1.004 + 0.5)
        level = self.speech_level()
        if not self.opening_done and not self.asked_at and rms > level:
            self.hello_at = now
        if self.opening_done and not playing:
            self.gate_open = False
            self.loud_s = 0.0
            if rms > level:
                self.last_loud_at = now
                self.voice_until = now + NOISE_HANG_S
            elif self.noise > NOISE_GATE_FROM and now > self.voice_until:
                # A loud room between the person's words: the model gets silence, so it can tell when they
                # have finished and does not take the hall for speech.
                frame.audio = bytes(len(frame.audio))
            return
        if self.opening_done and not self.gate_open:
            if rms > max(BARGE_RMS, BARGE_RATIO * self.out_level, 1.5 * level):
                self.loud_s += secs
            else:
                self.loud_s = max(0.0, self.loud_s - secs / 2)
            if self.loud_s >= BARGE_HOLD_S:
                self.gate_open = True
                self.barge_ins += 1
                logger.info(f"[live] barge-in let through (rms {rms}, assistant level {self.out_level:.0f})")
        if self.gate_open:
            self.last_loud_at = now
            return
        frame.audio = bytes(len(frame.audio))
    llm: Any = None
    notes: list[str] = field(default_factory=list)

    def add(self, who: str, text: str) -> None:
        text = text.strip()
        if not text:
            return
        if self.lines and self.lines[-1][0] == who:
            self.lines[-1][1] += " " + text
        else:
            self.lines.append([who, text])

    def flush_agent(self) -> None:
        if self.agent_buf.strip():
            self.add("Agent", re.sub(r"\s+", " ", self.agent_buf))
        self.agent_buf = ""

    def end_turn(self) -> None:
        """One assistant turn has finished playing: keep its words and the seconds of audio the model sent."""
        text = re.sub(r"\s+", " ", self.turn_text).strip()
        if text or self.turn_audio_s > 0.2:
            turn = {"text": text, "words": len(text.split()), "audioS": round(self.turn_audio_s, 2)}
            if self.playout:
                turn["lineS"] = round((self.playout.bytes_in - self.line_mark) / 8000, 2)
                self.line_mark = self.playout.bytes_in
            self.turns.append(turn)
        self.turn_text = ""
        self.turn_audio_s = 0.0

    def transcript(self) -> str:
        self.end_turn()
        self.flush_agent()
        return "\n".join(f"{who}: {text}" for who, text in self.lines)

    async def end(self, why: str, delay: float = 0.7) -> None:
        if self.ended:
            return
        self.ended = True
        self.notes.append(f"ended: {why}")
        p = self.playout
        logger.info(
            f"[live] ending ({why}): assistant speaking={self.bot_speaking}, "
            f"still to play {len(p.buf) / 8000 if p else 0:.2f}s, last audio in {time.perf_counter() - (p.last_in if p else 0):.2f}s ago"
        )
        await asyncio.sleep(delay)
        # Never hang up on our own sentence: wait until the phone has played everything we sent it.
        waited = time.perf_counter()
        while p and (p.playing() or time.perf_counter() - p.last_in < 0.5) and time.perf_counter() - waited < 8:
            await asyncio.sleep(0.05)
        await self.worker.queue_frames([EndFrame()])

    async def say(self, hint: str) -> None:
        await self.llm._send_user_text(hint)

    async def watchdog(self) -> None:
        """Silence and stall handling. All clocks start when the agent's audio has finished playing."""
        while not self.ended:
            await asyncio.sleep(0.25)
            now = time.perf_counter()
            if self.first_audio_s is None and self.asked_at and now - self.asked_at > STALL_S and "stall" not in self.notes:
                self.notes.append("stall")
                slow_until[self.model] = time.time() + 600
                logger.warning(f"[live] {self.model} no first audio in {STALL_S}s, next calls use the other model")
            if now - self.started > MAX_CALL_SECONDS:
                await self.end("call time limit")
                return
            if self.line_playing(now) or self.quiet_since is None:
                continue
            played = self.playout.last_sent if self.playout else 0.0
            quiet = now - max(self.quiet_since, self.last_loud_at, played)
            if self.recorded_at or self.ending:
                mark = self.recorded_at or self.ending_at
                # The closing sentence comes before the tool call, so it has usually finished playing by now.
                said_bye = self.bot_stopped_at > mark - 6.0 and now - max(self.bot_stopped_at, mark, played) > 0.6
                if said_bye or now - mark > 10.0:
                    await self.end("goodbye said")
                    return
                continue
            if quiet < SILENCE_S:
                continue
            self.silences += 1
            self.quiet_since = now
            self.last_loud_at = 0.0
            if self.silences == 1:
                await self.say("(The line has been silent for six seconds. Say only: Are you still there?)")
            else:
                self.ending = True
                self.ending_at = now
                await self.say("(Still silent. Say only: Sorry, I can't hear you. Goodbye.)")


class Stretch:
    """Slows speech down without changing its pitch (overlap-add with waveform matching, 8 kHz mono).
    The model speaks at about 3 words a second whatever it is told; the owner asked for slower."""

    N = 240  # 30 ms window
    HOP = 120  # output step, half a window
    SEEK = 64  # 8 ms each way to find the piece that lines up best

    def __init__(self, ratio: float):
        self.step = self.HOP / ratio
        self.window = np.hanning(self.N + 1)[: self.N].astype(np.float32)
        self.reset()

    def reset(self) -> None:
        self.x = np.zeros(0, dtype=np.float32)
        self.at = 0.0  # where the next piece is taken from, in input samples
        self.prev = -1  # where the last piece started
        self.tail = np.zeros(self.HOP, dtype=np.float32)

    def feed(self, pcm: bytes) -> bytes:
        self.x = np.concatenate([self.x, np.frombuffer(pcm, dtype=np.int16).astype(np.float32)])
        out = []
        while True:
            nominal = int(self.at)
            if nominal + self.SEEK + self.N > len(self.x):
                break
            lo = max(0, nominal - self.SEEK)
            start = nominal
            follow = self.prev + self.HOP
            if self.prev >= 0 and follow + self.N <= len(self.x):
                # The piece that continues the last one most naturally, near where we should be.
                region = self.x[lo : nominal + self.SEEK + self.N]
                start = lo + int(np.argmax(np.correlate(region, self.x[follow : follow + self.N], "valid")))
            piece = self.x[start : start + self.N] * self.window
            out.append(self.tail + piece[: self.HOP])
            self.tail = piece[self.HOP :].copy()
            self.prev = start
            self.at += self.step
            drop = min(start, int(self.at) - self.SEEK) - 1
            if drop > 4000:
                self.x = self.x[drop:]
                self.at -= drop
                self.prev -= drop
        if not out:
            return b""
        return np.clip(np.concatenate(out), -32768, 32767).astype(np.int16).tobytes()

    def flush(self) -> bytes:
        """The end of a turn: push the rest out and start clean for the next one."""
        if not len(self.x):
            return b""
        out = self.feed(bytes(2 * (self.N + self.SEEK + self.HOP)))
        self.reset()
        return out


class Playout:
    """The last step before the phone's websocket. Audio for the line goes out as one 20 ms frame of 8 kHz
    mu-law every 20 ms, on a clock, whatever size and rhythm it arrives in. An interruption empties it."""

    FRAME = 160
    START_BUFFER = 10 * 160  # 200 ms in hand before a turn starts, so a late packet does not leave a hole

    def __init__(self, ws: WebSocket):
        self.ws = ws
        self.send = ws.send_text
        self.buf = bytearray()
        self.template: dict = {}
        self.last_in = 0.0
        self.last_sent = 0.0
        self.frames = 0
        self.holes = 0
        self.max_gap_ms = 0
        self.bytes_in = 0
        self.cleared = 0
        self.stretch = Stretch(STRETCH) if STRETCH > 1.01 else None
        self.task: asyncio.Task | None = None
        ws.send_text = self.intercept  # type: ignore[method-assign]

    async def intercept(self, data: str) -> None:
        try:
            event = json.loads(data)
        except ValueError:
            event = {}
        if event.get("event") == "media":
            self.template = event
            audio = base64.b64decode(event["media"]["payload"])
            if self.stretch:
                audio = audioop.lin2ulaw(self.stretch.feed(audioop.ulaw2lin(audio, 2)), 2)
            self.buf.extend(audio)
            self.bytes_in += len(audio)
            self.last_in = time.perf_counter()
            if self.task is None:
                self.task = asyncio.create_task(self.run())
            return
        if event.get("event") == "clear":
            self.cleared += len(self.buf)
            self.buf.clear()
            if self.stretch:
                self.stretch.reset()
        await self.send(data)

    def playing(self) -> bool:
        return len(self.buf) > 0 or bool(self.stretch and len(self.stretch.x))

    def report(self) -> dict:
        return {
            "inS": round(self.bytes_in / 8000, 2),
            "sentS": round(self.frames * 0.02, 2),
            "clearedS": round(self.cleared / 8000, 2),
            "leftS": round(len(self.buf) / 8000, 2),
            "holes": self.holes,
            "maxGapMs": self.max_gap_ms,
        }

    async def run(self) -> None:
        nxt: float | None = None
        try:
            while True:
                now = time.perf_counter()
                if len(self.buf) < self.FRAME:
                    if self.stretch and len(self.stretch.x) and now - self.last_in > 0.06:
                        self.buf.extend(audioop.lin2ulaw(self.stretch.flush(), 2))
                    elif self.buf and now - self.last_in > 0.06:
                        self.buf.extend(b"\xff" * (self.FRAME - len(self.buf)))  # the last short piece of a turn
                    else:
                        nxt = None
                        await asyncio.sleep(0.004)
                    continue
                if nxt is None:
                    if len(self.buf) < self.START_BUFFER and now - self.last_in < 0.06:
                        await asyncio.sleep(0.004)
                        continue
                    gap = now - self.last_sent
                    if self.last_sent and 0.12 < gap < 1.0:
                        self.holes += 1
                        self.max_gap_ms = max(self.max_gap_ms, round(gap * 1000))
                    nxt = now
                frame = bytes(self.buf[: self.FRAME])
                del self.buf[: self.FRAME]
                event = {**self.template, "media": {"payload": base64.b64encode(frame).decode()}}
                await self.send(json.dumps(event))
                self.last_sent = time.perf_counter()
                self.frames += 1
                nxt += 0.02
                await asyncio.sleep(max(0.0, nxt - time.perf_counter()))
        except Exception as e:  # noqa: BLE001
            logger.info(f"[live] playout stopped: {type(e).__name__}")

    def stop(self) -> None:
        if self.task:
            self.task.cancel()


class Tap(FrameProcessor):
    """Watches frames go by for the transcript and the timers. Changes nothing."""

    def __init__(self, s: Session, after_model: bool):
        super().__init__()
        self.s = s
        self.after_model = after_model

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        s = self.s
        if self.after_model:
            if s.closed and isinstance(frame, (TTSAudioRawFrame, TTSTextFrame)):
                return
            if isinstance(frame, TTSAudioRawFrame):
                s.out_level = max(0.98 * s.out_level, audioop.rms(frame.audio, 2))
                s.turn_audio_s += len(frame.audio) / 2 / frame.sample_rate
                if s.first_audio_s is None:
                    s.first_audio_s = time.perf_counter() - s.started
                    logger.info(f"[live] first audio {s.first_audio_s:.2f}s after pickup model={s.model} leg={s.leg}")
            elif isinstance(frame, TTSTextFrame) and direction == FrameDirection.DOWNSTREAM:
                s.agent_buf += frame.text
                s.turn_text += frame.text
                logger.debug(f"[live] agent text {frame.text!r}")
            elif isinstance(frame, BotStartedSpeakingFrame):
                s.bot_speaking = True
                if s.last_loud_at:
                    logger.info(f"[live] gap {time.perf_counter() - s.last_loud_at:.2f}s from the owner's last sound to the assistant")
            elif isinstance(frame, BotStoppedSpeakingFrame):
                if s.bot_speaking:
                    s.bot_speaking = False
                    s.opening_done = True
                    s.closed = s.recorded_at is not None
                    s.quiet_since = s.bot_stopped_at = time.perf_counter()
                    s.end_turn()
                    s.flush_agent()
                    if s.lines and s.leg == "browser":
                        await self.push_frame(
                            OutputTransportMessageUrgentFrame(message={"type": "line", "who": "Agent", "text": s.lines[-1][1]})
                        )
        else:
            if isinstance(frame, InputAudioRawFrame):
                s.gate(frame)
            elif isinstance(frame, InterruptionFrame) and s.bot_speaking:
                s.cuts += 1
                logger.info("[live] the assistant's sentence was cut by an interruption")
            elif isinstance(frame, TranscriptionFrame):
                s.flush_agent()
                s.add("Owner", frame.text)
                s.user_spoke = True
                s.quiet_since = time.perf_counter()
            elif isinstance(frame, UserStartedSpeakingFrame):
                s.user_speaking = True
            elif isinstance(frame, UserStoppedSpeakingFrame):
                s.user_speaking = False
                s.quiet_since = time.perf_counter()
        await self.push_frame(frame, direction)


class BrowserSerializer(FrameSerializer):
    """Browser leg: raw 16 kHz PCM in, raw 24 kHz PCM out, small JSON messages for the page."""

    async def serialize(self, frame: Frame) -> str | bytes | None:
        if isinstance(frame, InterruptionFrame):
            return json.dumps({"type": "clear"})
        if isinstance(frame, AudioRawFrame):
            return frame.audio
        if isinstance(frame, OutputTransportMessageUrgentFrame):
            return json.dumps(frame.message)
        return None

    async def deserialize(self, data: str | bytes) -> Frame | None:
        if isinstance(data, bytes) and data:
            return InputAudioRawFrame(audio=data, sample_rate=16000, num_channels=1)
        return None


class LiveLLM(GeminiLiveLLMService):
    """Pipecat 1.8.1 only knows the 3.x live models by name. gemini-4-live starts a turn the same way."""

    @property
    def _is_gemini_3(self) -> bool:
        return True


slow_until: dict[str, float] = {}
recent: list[dict] = []
recorded_bookings: set[str] = set()


def pick_model() -> str:
    return MODELS[1] if slow_until.get(MODELS[0], 0) > time.time() else MODELS[0]


async def run_call(ws: WebSocket, serializer: FrameSerializer, s: Session) -> None:
    transport = FastAPIWebsocketTransport(
        websocket=ws,
        params=FastAPIWebsocketParams(audio_in_enabled=True, audio_out_enabled=True, serializer=serializer),
    )
    llm = LiveLLM(
        api_key=os.environ["GOOGLE_API_KEY"],
        tools=TOOLS,
        settings=GeminiLiveLLMService.Settings(
            model=f"models/{s.model}",
            voice=VOICE,
            system_instruction=instruction(s.info),
            thinking=ThinkingConfig(thinking_level=os.getenv("VOICE_LIVE_THINKING", "LOW")),
            # Start sensitivity stays at the default: set to low, a quick quiet "yes" was not heard at all
            # (TESTS.md, runs 4 and 5). The echo gate is what keeps the assistant's own voice out.
            vad=GeminiVADParams(silence_duration_ms=END_OF_TURN_MS),
        ),
    )

    async def record_answer(params: FunctionCallParams) -> None:
        kind = str(params.arguments.get("answer", ""))
        once_key = s.booking_id or ""
        if s.answer or (once_key and once_key in recorded_bookings):
            await params.result_callback({"recorded": False, "note": "Already recorded. Say goodbye."})
            return
        if not s.user_spoke:
            # A silent line is "could not reach", never an answer (TESTS.md run 8.3 recorded "no" on silence).
            await params.result_callback({"recorded": False, "note": "Nobody has spoken. Nothing to record."})
            return
        if kind not in ("yes", "no", "other_time"):
            await params.result_callback({"recorded": False, "note": "answer must be yes, no or other_time"})
            return
        answer: dict = {"kind": kind, "readBy": f"{s.model} (live call)"}
        when = other_time_iso(params.arguments.get("other_time")) if kind == "other_time" else None
        if when:
            answer["otherTime"] = when
        s.answer = answer
        s.recorded_at = time.perf_counter()
        s.closed = not s.bot_speaking and s.recorded_at - s.bot_stopped_at < 6.0
        if once_key:
            recorded_bookings.add(once_key)
        logger.info(f"[live] record_answer {kind} {when or ''} booking={s.booking_id}")
        await params.result_callback({"recorded": True, "next": "Done. Say nothing more."})

    s.llm = llm
    llm.register_function("record_answer", record_answer)
    if s.leg != "browser":
        s.playout = Playout(ws)

    context = LLMContext()
    user_agg, assistant_agg = LLMContextAggregatorPair(context, realtime_service_mode=True)
    pipeline = Pipeline(
        [transport.input(), user_agg, Tap(s, False), llm, Tap(s, True), transport.output(), assistant_agg]
    )
    worker = PipelineWorker(
        pipeline,
        params=PipelineParams(audio_in_sample_rate=16000, audio_out_sample_rate=24000),
        idle_timeout_secs=40,
    )
    s.worker = worker
    runner = WorkerRunner(handle_sigint=False)
    await runner.add_workers(worker)

    @transport.event_handler("on_client_connected")
    async def on_connected(_t: Any, _c: Any) -> None:
        # People say hello as they pick up. Let them: wait up to 1.5 s for it, and until they have finished.
        t0 = time.perf_counter()
        while not s.ended:
            await asyncio.sleep(0.05)
            now = time.perf_counter()
            if (not s.hello_at and now - t0 >= HELLO_WAIT_S) or (s.hello_at and now - s.hello_at >= 0.5) or now - t0 >= 5:
                break
        s.asked_at = time.perf_counter()
        heard = "The person said hello." if s.hello_at else "The person has not said anything yet."
        logger.info(f"[live] opening asked {s.asked_at - t0:.2f}s after pickup, hello heard: {bool(s.hello_at)}")
        context.add_message(
            {"role": "developer", "content": f"The call was just picked up. {heard} Say your one short opening sentence now, slowly."}
        )
        await worker.queue_frames([LLMRunFrame()])

    @transport.event_handler("on_client_disconnected")
    async def on_disconnected(_t: Any, _c: Any) -> None:
        s.notes.append("the other side hung up")
        s.ended = True
        await runner.cancel()

    dog = asyncio.create_task(s.watchdog())
    try:
        await runner.run()
    finally:
        s.ended = True
        dog.cancel()
        if s.playout:
            s.playout.stop()
        await finish(s)


async def finish(s: Session) -> None:
    transcript = s.transcript()
    said = " ".join(text for who, text in s.lines if who == "Owner")[:1000]
    result: dict = {}
    if s.booking_id and s.answer:
        result = await bridge("answer", s.booking_id, {"answer": {**s.answer, "said": said}, "transcript": transcript})
    elif s.booking_id and s.leg == "phone":
        why = "the call ended before an answer" if s.user_spoke else "the call was answered but nobody spoke"
        result = await bridge("unreachable", s.booking_id, {"why": why, "transcript": transcript})
    if s.booking_id:
        phone_calls.pop(s.booking_id, None)
    row = {
        "booking": s.booking_id,
        "leg": s.leg,
        "model": s.model,
        "firstAudioS": round(s.first_audio_s, 2) if s.first_audio_s is not None else None,
        "seconds": round(time.perf_counter() - s.started, 1),
        "answer": s.answer,
        "bookingStatus": result.get("status") or result.get("error"),
        "bargeIns": s.barge_ins,
        "cuts": s.cuts,
        "tag": s.tag,
        "notes": s.notes,
        "line": s.playout.report() if s.playout else None,
        "noise": round(s.noise),
        "turns": s.turns,
        "transcript": transcript,
    }
    recent.append(row)
    del recent[:-60]
    logger.info(f"[live] call done {json.dumps(row, ensure_ascii=False)}")


app = FastAPI()
info_cache: dict[str, tuple[float, dict]] = {}
phone_calls: dict[str, dict] = {}
last_phone_call = 0.0


async def booking_info(booking_id: str, fresh: bool = False) -> dict:
    hit = info_cache.get(booking_id)
    if hit and not fresh and time.time() - hit[0] < 300:
        return hit[1]
    info = await bridge("get", booking_id)
    if info.get("ok"):
        info_cache[booking_id] = (time.time(), info)
    return info


@app.get("/health")
async def health() -> dict:
    return {
        "ok": True,
        "models": MODELS,
        "using": pick_model(),
        "phone": bool(twilio_env()),
        "phoneCallsOpen": len(phone_calls),
        "recent": [{k: v for k, v in r.items() if k not in ("transcript", "turns")} for r in recent[-5:]],
    }


@app.get("/result")
async def result_route(req: Request, tag: str = "") -> dict:
    if "x-forwarded-for" in req.headers:
        return {}
    return next((r for r in reversed(recent) if tag and r["tag"] == tag), {})


@app.get("/info")
async def info_route(booking: str = "") -> dict:
    if not booking:
        return SAMPLE
    info = await booking_info(booking, fresh=True)
    return info if info.get("ok") else JSONResponse(info, status_code=404)


@app.get("/")
async def page() -> HTMLResponse:
    return HTMLResponse((HERE / "page.html").read_text(), headers={"Cache-Control": "no-store"})


@app.websocket("/browser")
async def browser_ws(ws: WebSocket) -> None:
    await ws.accept()
    booking_id = ws.query_params.get("booking") or None
    info = await booking_info(booking_id) if booking_id else SAMPLE
    if not info.get("ok"):
        await ws.close(code=4404)
        return
    if booking_id and not info.get("open"):
        booking_id = None
    s = Session(booking_id=booking_id, info=info, leg="browser", model=pick_model())
    await run_call(ws, BrowserSerializer(), s)


# ---- The phone leg. The only thing this service asks Twilio to change is: create one outbound call to
# OWNER_TEST_PHONE, and end that same call. Numbers are read, never bought or edited.


def twilio_env() -> dict | None:
    e = os.environ
    if not (e.get("TWILIO_ACCOUNT_SID") and e.get("TWILIO_AUTH_TOKEN") and e.get("OWNER_TEST_PHONE")):
        return None
    return {"sid": e["TWILIO_ACCOUNT_SID"], "token": e["TWILIO_AUTH_TOKEN"], "to": e["OWNER_TEST_PHONE"].replace(" ", "")}


def scrub(text: str, env: dict) -> str:
    out = text.replace(env["to"], "(owner phone)").replace(env["sid"], "(account)")
    return re.sub(r"\+\d{7,}", "(number)", out)


caller_id_cache: dict[str, str] = {}


async def caller_id(env: dict, http: httpx.AsyncClient) -> str:
    """An existing voice number of the account in the owner's country if there is one. Read only."""
    if "from" in caller_id_cache:
        return caller_id_cache["from"]
    chosen = os.getenv("TWILIO_FROM_NUMBER", "").replace(" ", "")
    started = time.perf_counter()
    try:
        res = await http.get(
            f"https://api.twilio.com/2010-04-01/Accounts/{env['sid']}/IncomingPhoneNumbers.json?PageSize=100",
            auth=(env["sid"], env["token"]),
        )
        res.raise_for_status()
        numbers = [n["phone_number"] for n in res.json()["incoming_phone_numbers"] if n.get("capabilities", {}).get("voice")]
        same = [n for n in numbers if n[:3] == env["to"][:3] or (n.startswith("+1") and env["to"].startswith("+1"))]
        if same:
            chosen = same[0]
        elif not chosen and numbers:
            chosen = numbers[0]
        ms = round((time.perf_counter() - started) * 1000)
        logger.info(f"[twilio] list numbers {ms}ms ok voice numbers={len(numbers)} same country={len(same)}")
    except Exception as e:  # noqa: BLE001
        logger.info(f"[twilio] list numbers error {scrub(str(e), env)}")
    if chosen:
        caller_id_cache["from"] = chosen
    return chosen


async def place_call(booking_id: str) -> tuple[int, dict]:
    global last_phone_call
    env = twilio_env()
    if not env:
        return 503, {"error": "the phone is not set up on this machine"}
    if phone_calls:
        return 409, {"error": "another phone call is in progress"}
    if time.time() - last_phone_call < OPEN_CALL_GAP_S:
        return 429, {"error": "a call was just placed, wait a few seconds"}
    info = await booking_info(booking_id, fresh=True)
    if not info.get("ok") or not info.get("open"):
        return 409, {"error": "no open booking with this id"}
    if not str(info["doorId"]).startswith("door-demo"):
        return 409, {"error": "phone calls are made only for demo businesses today"}
    key = secrets.token_hex(16)
    twiml = (
        f'<?xml version="1.0" encoding="UTF-8"?><Response><Connect><Stream url="{PUBLIC_URL.replace("https://", "wss://")}/ws">'
        f'<Parameter name="bookingId" value="{escape(booking_id, quote=True)}"/><Parameter name="key" value="{key}"/>'
        f"</Stream></Connect></Response>"
    )
    phone_calls[booking_id] = {"key": key, "info": info, "at": time.time()}
    last_phone_call = time.time()
    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=10) as http:
            res = await http.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{env['sid']}/Calls.json",
                auth=(env["sid"], env["token"]),
                data={
                    "To": env["to"],
                    "From": await caller_id(env, http),
                    "Twiml": twiml,
                    "StatusCallback": f"{PUBLIC_URL}/twilio/status/{booking_id}?k={key}",
                    "Timeout": str(RING_SECONDS),
                    "TimeLimit": str(MAX_CALL_SECONDS),
                },
            )
        body = res.json()
        if res.status_code >= 300 or not body.get("sid"):
            raise RuntimeError(f"HTTP {res.status_code} code {body.get('code')} {body.get('message', '')}")
        phone_calls[booking_id]["callSid"] = body["sid"]
        logger.info(f"[twilio] create call {round((time.perf_counter() - started) * 1000)}ms ok {body['sid']}")
        return 200, {"ref": body["sid"], "url": f"{PUBLIC_URL}/"}
    except Exception as e:  # noqa: BLE001
        phone_calls.pop(booking_id, None)
        msg = scrub(str(e), env)
        logger.info(f"[twilio] create call {round((time.perf_counter() - started) * 1000)}ms error {msg}")
        return 502, {"error": f"phone call failed: {msg}"}


@app.post("/call")
async def call_route(req: Request) -> JSONResponse:
    body = await req.json()
    status, out = await place_call(str(body.get("bookingId", "")))
    return JSONResponse(out, status_code=status)


@app.post("/calls")
async def calls_route(req: Request) -> JSONResponse:
    """Same request the app's call channel sends to the basic voice service: { door, booking }."""
    body = await req.json()
    status, out = await place_call(str((body.get("booking") or {}).get("id", "")))
    return JSONResponse(out, status_code=status)


@app.post("/twilio/status/{booking_id}")
async def twilio_status(booking_id: str, req: Request, k: str = "") -> dict:
    call = phone_calls.get(booking_id)
    form = {k: v[0] for k, v in parse_qs((await req.body()).decode()).items()}
    status = str(form.get("CallStatus", ""))
    logger.info(f"[twilio] call for {booking_id} status {status} {form.get('CallDuration', 0)}s")
    if not call or not secrets.compare_digest(k, call["key"]):
        return {"ok": True}
    if status in ("no-answer", "busy", "failed", "canceled") or (status == "completed" and not call.get("stream")):
        phone_calls.pop(booking_id, None)
        why = "nobody answered the call" if status == "no-answer" else f"the call ended as {status}"
        await bridge("unreachable", booking_id, {"why": why, "transcript": ""})
    return {"ok": True}


@app.websocket("/ws")
async def twilio_ws(ws: WebSocket) -> None:
    await ws.accept()
    env = twilio_env()
    start: dict = {}
    try:
        for _ in range(3):
            msg = json.loads(await asyncio.wait_for(ws.receive_text(), timeout=5))
            if msg.get("event") == "start":
                start = msg["start"]
                break
    except Exception:  # noqa: BLE001
        pass
    params = start.get("customParameters") or {}
    booking_id = str(params.get("bookingId", ""))
    call = phone_calls.get(booking_id)
    if not env or not call or not secrets.compare_digest(str(params.get("key", "")), call["key"]) or call.get("stream"):
        logger.info("[live] media stream refused: no matching call")
        await ws.close()
        return
    call["stream"] = start["streamSid"]
    s = Session(booking_id=booking_id, info=call["info"], leg="phone", model=pick_model())
    serializer = TwilioFrameSerializer(
        stream_sid=start["streamSid"], call_sid=start.get("callSid"), account_sid=env["sid"], auth_token=env["token"]
    )
    await run_call(ws, serializer, s)


@app.websocket("/ws-sim")
async def twilio_sim_ws(ws: WebSocket) -> None:
    """The phone leg for sim.py: same Twilio stream format and audio path, no phone. This machine only."""
    await ws.accept()
    if "x-forwarded-for" in ws.headers or (ws.client and ws.client.host != "127.0.0.1"):
        await ws.close()
        return
    await ws.receive_text()
    start = json.loads(await ws.receive_text())["start"]
    s = Session(booking_id=None, info=SAMPLE, leg="phone-sim", model=pick_model(), tag=ws.query_params.get("tag", ""))
    serializer = TwilioFrameSerializer(
        stream_sid=start["streamSid"], params=TwilioFrameSerializer.InputParams(auto_hang_up=False)
    )
    await run_call(ws, serializer, s)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
