"""An AI calls the AI: a second live model plays the business owner over the phone's audio path
(Twilio media stream format, 8 kHz mu-law, with an echo of the assistant mixed back in) through six scripted
behaviours, and the turn taking is measured on the owner's side of the line. No phone rings.

  uv run python selftest.py "<what changed>" [scenario ...]

Appends one row per call to TESTS.md. Measured per call:
  over   times the assistant started speaking while the owner was still speaking (pauses inside a sentence count
         as still speaking). The opening at pickup is not counted: the owner's "hello" lands on it by design.
  cuts   times the assistant's own sentence was cut off while it was playing
  gap    seconds from the owner's last word to the assistant's first word (largest, and the average)
  answer whether the right answer was recorded
  opening words and facts: how long the first sentence is and how many booking facts it gives away (target 0)
  longest: the assistant's longest turn in words (target under 15)
  w/s    words the assistant spoke divided by the seconds of its audio that reached the phone (target 2.2 to 2.8)
  model s, line s: seconds of audio the model produced and seconds that reached the phone as 8 kHz mu-law.
         The line gets a little less: the silence the model adds after each sentence is dropped. More on the
         line than from the model would mean stretched audio, much less would mean skipped speech.
  holes  gaps of more than 120 ms between two frames inside a turn: counted by the service where it sends,
         then as the frames arrive in this test (which runs three calls at once and adds its own jitter)
  burst  the most frames that arrived within 100 ms (real time is 5 or 6)
  odd    frames that were not 20 ms of 8 kHz mu-law
"""

import asyncio
import audioop
import base64
import json
import os
import re
import sys
import time
import uuid
from datetime import datetime
from pathlib import Path

import httpx
import numpy as np
import soxr
import websockets
from dotenv import load_dotenv
from google import genai
from google.genai import types

HERE = Path(__file__).resolve().parent
load_dotenv(HERE.parent / ".env.local", override=True)

BASE = os.getenv("SELFTEST_BASE", "127.0.0.1:8788")
OWNER_MODEL = os.getenv("SIM_MODEL", "gemini-3.8-live")
ECHO_GAIN = float(os.getenv("SELFTEST_ECHO_GAIN", "0.25"))
ECHO_DELAY_S = 0.12
LOUD = 300
CHUNK = 320  # 20 ms of 8 kHz 16-bit audio

CONFIRM = "If the caller asks whether something is right, say: Yes, that's right."
ROOM = (
    "You have room tomorrow evening. You do not know yet what the caller wants: let them tell you, ask for what "
    "you still need (what, when, how many) one short question at a time, then say you can take it."
)
HELLO = "Hello, Kuura Aurora Tours?"
# name: (how the owner behaves, the right answer, what the owner says at pickup)
SCENARIOS: dict[str, tuple[str | None, str | None, str]] = {
    "piece by piece": (
        "You answer the way busy owners really do: a few words, one short question at a time, in this order. "
        "When the caller asks if they can book: 'Sure, what do you need?' When they said what: 'For when?' "
        "When they said when: 'How many?' When they said how many: 'What name?' When they said the name or that "
        "it comes later: 'Okay, that's fine, we have room.' Skip a question the caller already answered. "
        "Never say the details yourself.",
        "yes",
        "Yes?",
    ),
    "quick yes": (f"{ROOM} Every answer is three or four words. {CONFIRM}", "yes", HELLO),
    "slow thinker": (
        f"{ROOM} You think out loud before you answer, like: 'Hmm, tomorrow... let me think... nine o'clock... "
        f"yeah, okay, we can do that.' {CONFIRM}",
        "yes",
        HELLO,
    ),
    "talks over": (f"{ROOM} Keep it brief. {CONFIRM}", "yes", HELLO),
    "another time": (
        "Ask what they need, when and how many, one short question at a time. You cannot do 9 in the evening. "
        "You can do the same day at 10 in the evening. Offer that. If the caller repeats it back, confirm it.",
        "other_time",
        HELLO,
    ),
    "long rambling": (
        f"{ROOM} When you know what they want, give one long rambling answer of about six sentences: your busy "
        f"week, the minibus that broke down, your new guide. Only at the very end say that yes, you have room. {CONFIRM}",
        "yes",
        HELLO,
    ),
    "says no": (
        "Ask what they need and for when. Then say sorry, you are fully booked that evening and every evening "
        "this week, you cannot take it.",
        "no",
        HELLO,
    ),
    "silence": (None, None, ""),
}
PIECES = SCENARIOS["piece by piece"]
# The same realistic owner, standing in a loud hall: steady noise with swells on the line the whole call.
SCENARIOS = {"piece by piece": PIECES, "loud hall": PIECES, **SCENARIOS}
NOISE_RMS = int(os.getenv("SELFTEST_NOISE_RMS", "700"))
OWNER = (
    "You are Mika, the owner of Kuura Aurora Tours, a small northern lights tour company in Rovaniemi. Your phone "
    "just rang and you picked up. You are busy and friendly. Speak English in short everyday sentences, like on a "
    "real phone call. {behaviour} When the caller says goodbye, say bye in two words and stop."
)
FACTS = {
    "what": r"tour|northern|lights|aurora|minibus",
    "when": r"tomorrow|tonight|friday|december|\bnine\b|\b9\b|evening|o'clock",
    "how many": r"\btwo\b|\b2\b|people|person",
    "name": r"maria",
    "findland": r"findland",
}


def facts_in(text: str) -> int:
    return sum(1 for pattern in FACTS.values() if re.search(pattern, text.lower()))


def rms(pcm: bytes) -> int:
    return audioop.rms(pcm, 2) if pcm else 0


async def run_one(name: str, client: genai.Client) -> dict:
    behaviour, expected, pickup = SCENARIOS[name]
    tag = uuid.uuid4().hex[:10]
    to_bot = bytearray()
    echo = bytearray(int(ECHO_DELAY_S * 8000) * 2)
    to_owner = bytearray()
    up = soxr.ResampleStream(8000, 16000, 1, dtype="int16")
    down_owner = soxr.ResampleStream(24000, 8000, 1, dtype="int16")
    m = {"over": 0, "cuts": 0, "gaps": [], "segments": 0, "line_s": 0.0, "holes": 0, "burst": 0, "odd": 0}
    arrivals: list[float] = []
    heard = bytearray()
    rng = np.random.default_rng(7)
    noise_on = name == "loud hall"
    st = {
        "agent_loud": 0.0, "seg_start": 0.0, "last_owner_loud": 0.0, "owner_spoke": False, "pause_left": 0,
        "since_pause": 0, "nudged": False, "done": False,
    }  # fmt: skip

    def owner_talking() -> bool:
        return len(to_bot) > 0 or st["pause_left"] > 0 or time.perf_counter() - st["last_owner_loud"] < 0.25

    async with websockets.connect(f"ws://{BASE}/ws-sim?tag={tag}") as bot:
        await bot.send(json.dumps({"event": "connected"}))
        await bot.send(json.dumps({"event": "start", "start": {"streamSid": "MZsim", "callSid": "CAsim"}}))

        async def line_out() -> None:
            """What the phone sends to the assistant every 20 ms: the owner's voice plus an echo of the assistant."""
            nxt = time.perf_counter()
            while not st["done"]:
                own = b""
                if st["pause_left"] > 0:
                    st["pause_left"] -= 1
                elif to_bot:
                    own = bytes(to_bot[:CHUNK])
                    del to_bot[:CHUNK]
                    if name == "slow thinker":
                        st["since_pause"] += 1
                        if st["since_pause"] >= 60 and len(to_bot) > CHUNK * 15:
                            st["since_pause"] = 0
                            st["pause_left"] = 35  # 0.7 s of silence in the middle of a sentence
                own += bytes(CHUNK - len(own))
                if rms(own) > LOUD:
                    st["last_owner_loud"] = time.perf_counter()
                    st["owner_spoke"] = True
                back = bytes(echo[:CHUNK])
                del echo[:CHUNK]
                back += bytes(CHUNK - len(back))
                mixed = audioop.add(own, audioop.mul(back, 2, ECHO_GAIN), 2)
                if noise_on:
                    swell = 1.0 + 0.5 * np.sin(time.perf_counter() * 1.7)
                    hall = np.clip(rng.normal(0, NOISE_RMS * swell, CHUNK // 2), -30000, 30000).astype(np.int16)
                    mixed = audioop.add(mixed, hall.tobytes(), 2)
                payload = base64.b64encode(audioop.lin2ulaw(mixed, 2)).decode()
                await bot.send(json.dumps({"event": "media", "streamSid": "MZsim", "media": {"payload": payload}}))
                nxt += 0.02
                await asyncio.sleep(max(0, nxt - time.perf_counter()))

        async def line_in(owner) -> None:
            """What the phone plays: the assistant's audio. Segments, cuts and gaps are measured here."""
            async for msg in bot:
                event = json.loads(msg)
                now = time.perf_counter()
                if event.get("event") == "clear":
                    if now - st["agent_loud"] < 0.3:
                        m["cuts"] += 1
                    del echo[int(ECHO_DELAY_S * 8000) * 2 :]
                    continue
                if event.get("event") != "media":
                    continue
                pcm = audioop.ulaw2lin(base64.b64decode(event["media"]["payload"]), 2)
                # What reaches the phone, frame by frame: every frame 20 ms (160 bytes of mu-law), no hole over
                # 120 ms inside a turn, never more than a few frames at once.
                m["line_s"] += len(pcm) / 2 / 8000
                if len(pcm) != CHUNK:
                    m["odd"] += 1
                if arrivals and 0.12 < now - arrivals[-1] < 1.0:
                    m["holes"] += 1
                arrivals.append(now)
                while now - arrivals[0] > 0.1:
                    arrivals.pop(0)
                m["burst"] = max(m["burst"], len(arrivals))
                echo.extend(pcm)
                heard.extend(pcm)
                to_owner.extend(up.resample_chunk(np.frombuffer(pcm, dtype=np.int16)).tobytes())
                if rms(pcm) > LOUD:
                    if now - st["agent_loud"] > 0.6:
                        m["segments"] += 1
                        st["seg_start"] = now
                        if m["segments"] > 1:
                            if owner_talking():
                                m["over"] += 1
                            elif st["owner_spoke"]:
                                m["gaps"].append(now - st["last_owner_loud"])
                        st["owner_spoke"] = False
                    st["agent_loud"] = now
                if name == "talks over" and owner and not st["nudged"] and m["segments"] == 3 and now - st["seg_start"] > 0.5:
                    st["nudged"] = True
                    await owner.send_realtime_input(text="(Interrupt the caller right now. Say loudly: Yes yes, that's right, that's fine!)")

        async def with_owner() -> None:
            if behaviour is None:
                await line_in(None)
                return
            config = types.LiveConnectConfig(
                response_modalities=["AUDIO"], system_instruction=OWNER.format(behaviour=behaviour)
            )
            async with client.aio.live.connect(model=OWNER_MODEL, config=config) as owner:

                async def feed_owner() -> None:
                    while True:
                        chunk = bytes(to_owner[:640])
                        del to_owner[:640]
                        chunk += bytes(640 - len(chunk))
                        await owner.send_realtime_input(audio=types.Blob(data=chunk, mime_type="audio/pcm;rate=16000"))
                        await asyncio.sleep(0.02)

                async def speak() -> None:
                    while True:
                        async for msg in owner.receive():
                            if msg.server_content and msg.server_content.interrupted:
                                to_bot.clear()
                            if msg.data:
                                to_bot.extend(down_owner.resample_chunk(np.frombuffer(msg.data, dtype=np.int16)).tobytes())

                tasks = [asyncio.create_task(speak()), asyncio.create_task(feed_owner())]
                await owner.send_realtime_input(text=f"(You just picked up. Say only: {pickup})")
                try:
                    await line_in(owner)
                finally:
                    for t in tasks:
                        t.cancel()

        pump = asyncio.create_task(line_out())
        try:
            await asyncio.wait_for(with_owner(), timeout=110)
        except (websockets.ConnectionClosed, TimeoutError):
            pass
        finally:
            st["done"] = True
            pump.cancel()

    result: dict = {}
    async with httpx.AsyncClient(timeout=5) as http:
        for _ in range(20):
            result = (await http.get(f"http://{BASE}/result", params={"tag": tag})).json()
            if result:
                break
            await asyncio.sleep(0.5)
    got = (result.get("answer") or {}).get("kind")
    if os.getenv("SELFTEST_WAV"):
        import wave

        with wave.open(f"{os.environ['SELFTEST_WAV']}-{name.replace(' ', '-')}.wav", "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(8000)
            w.writeframes(bytes(heard))
    turns = [t for t in result.get("turns", []) if t["words"]]
    words = sum(t["words"] for t in turns)
    model_s = sum(t["audioS"] for t in result.get("turns", []))
    return {
        "open_words": turns[0]["words"] if turns else None,
        "open_facts": facts_in(turns[0]["text"]) if turns else None,
        "longest": max((t["words"] for t in turns), default=None),
        "turns": len(turns),
        "wps": words / m["line_s"] if m["line_s"] and words else None,
        "model_s": model_s,
        "line_s": m["line_s"],
        "holes": m["holes"],
        "sent_holes": (result.get("line") or {}).get("holes", 0),
        "burst": m["burst"],
        "odd": m["odd"],
        "scenario": name,
        "over": m["over"],
        "cuts": m["cuts"],
        "gap_max": max(m["gaps"]) if m["gaps"] else None,
        "gap_avg": sum(m["gaps"]) / len(m["gaps"]) if m["gaps"] else None,
        "answer_ok": got == expected,
        "answer": got,
        "first_audio": result.get("firstAudioS"),
        "seconds": result.get("seconds"),
        "transcript": result.get("transcript", ""),
    }


async def main() -> None:
    change = sys.argv[1] if len(sys.argv) > 1 else "(no label)"
    names = sys.argv[2:] or list(SCENARIOS)
    client = genai.Client(api_key=os.environ["GOOGLE_API_KEY"])
    # Three calls at a time: with six at once the live API dropped transcripts and some audio.
    limit = asyncio.Semaphore(int(os.getenv("SELFTEST_PARALLEL", "3")))

    async def limited(n: str) -> dict:
        async with limit:
            return await run_one(n, client)

    rows = await asyncio.gather(*(limited(n) for n in names))
    stamp = datetime.now().strftime("%H:%M:%S")
    f = lambda v: "-" if v is None else f"{v:.2f}"  # noqa: E731
    n = lambda v: "-" if v is None else str(v)  # noqa: E731
    out = HERE / "TESTS.md"
    lines = []
    for r in rows:
        lines.append(
            f"| {stamp} | {change} | {r['scenario']} | {n(r['open_words'])} | {n(r['open_facts'])} | {n(r['longest'])} | "
            f"{f(r['wps'])} | {f(r['model_s'])} | {f(r['line_s'])} | {r['sent_holes']}/{r['holes']} | {r['burst']} | {r['odd']} | {r['over']} | {r['cuts']} | "
            f"{f(r['gap_avg'])} | {'yes' if r['answer_ok'] else 'NO'} ({r['answer'] or 'none'}) | {f(r['seconds'])} |"
        )
    with out.open("a") as fh:
        fh.write("\n".join(lines) + "\n")
    print("\n".join(lines))
    log = HERE / ".selftest-transcripts.log"
    with log.open("a") as fh:
        for r in rows:
            fh.write(f"--- {stamp} {change} / {r['scenario']}\n{r['transcript']}\n")

    def ok(r: dict) -> bool:
        spoke = r["scenario"] != "silence"
        return (
            r["over"] == 0
            and r["answer_ok"]
            and (r["cuts"] == 0 or r["scenario"] == "talks over")
            and r["open_facts"] == 0
            and (r["longest"] or 0) < 15
            and (not spoke or (r["wps"] or 9) <= 2.8)
            and r["sent_holes"] == 0
            and r["odd"] == 0
            and r["burst"] <= 12
        )

    bad = [r["scenario"] for r in rows if not ok(r)]
    print("CLEAN RUN" if not bad else f"NOT CLEAN: {', '.join(bad)}")


asyncio.run(main())
