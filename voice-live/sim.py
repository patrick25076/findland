"""A simulated owner: a second live model answers the agent's call over the browser leg, by voice.
Run: uv run python sim.py yes|no|other|silence [bookingId]. The result is the "call done" line in /tmp/talk.log."""

import asyncio
import audioop
import base64
import json
import os
import sys
from pathlib import Path

import numpy as np
import soxr
import websockets
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(Path(__file__).resolve().parent.parent / ".env.local", override=True)

MODE = sys.argv[1] if len(sys.argv) > 1 else "yes"
BOOKING = sys.argv[2] if len(sys.argv) > 2 else ""
# SIM_LEG=phone speaks Twilio's media stream format (8 kHz mu-law) to /ws-sim: the phone's audio path, no phone.
PHONE = os.getenv("SIM_LEG") == "phone"
URL = os.getenv("SIM_URL", "ws://127.0.0.1:8788/" + ("ws-sim" if PHONE else "browser")) + (f"?booking={BOOKING}" if BOOKING else "")
IN_RATE = 8000 if PHONE else 24000
OUT_RATE = 8000 if PHONE else 16000
CHUNK = OUT_RATE // 50 * 2
OWNER_MODEL = os.getenv("SIM_MODEL", "gemini-3.8-live")

BEHAVIOUR = {
    "yes": "You can take the job. If the caller repeats the details and asks if that is right, say yes, that's right.",
    "no": "You are fully booked that day. You cannot take it and you have no other time to offer.",
    "other": "You cannot do 9 in the morning. You can do the same day at 2 in the afternoon. Offer that. "
    "If the caller repeats it back, confirm it.",
}
OWNER = (
    "You are Mika, the owner of Koski Plumbing, a small plumbing company. Your phone just rang and you picked up. "
    "You are a busy, friendly tradesman. Speak English in short everyday sentences, like on a real phone call. "
    "Answer only what you are asked. {behaviour} When the caller says goodbye, say bye in two words and stop."
)


async def main() -> None:
    client = genai.Client(api_key=os.environ["GOOGLE_API_KEY"])
    to_bot = bytearray()
    to_owner = bytearray()
    heard = bytearray()
    down = soxr.ResampleStream(IN_RATE, 16000, 1, dtype="int16")
    down_owner = soxr.ResampleStream(24000, OUT_RATE, 1, dtype="int16")
    done = asyncio.Event()

    async with websockets.connect(URL) as bot:

        if PHONE:
            await bot.send(json.dumps({"event": "connected"}))
            await bot.send(json.dumps({"event": "start", "start": {"streamSid": "MZsim", "callSid": "CAsim"}}))

        async def pump() -> None:
            while not done.is_set():
                chunk = bytes(to_bot[:CHUNK])
                del to_bot[:CHUNK]
                chunk += b"\x00" * (CHUNK - len(chunk))
                if PHONE:
                    payload = base64.b64encode(audioop.lin2ulaw(chunk, 2)).decode()
                    await bot.send(json.dumps({"event": "media", "streamSid": "MZsim", "media": {"payload": payload}}))
                else:
                    await bot.send(chunk)
                await asyncio.sleep(0.02)

        def pcm_from(msg: str | bytes) -> bytes | None:
            if not PHONE:
                return msg if isinstance(msg, bytes) else None
            event = json.loads(msg)
            if event.get("event") != "media":
                return None
            return audioop.ulaw2lin(base64.b64decode(event["media"]["payload"]), 2)

        async def run_owner() -> None:
            if MODE == "silence":
                async for _ in bot:
                    pass
                return
            config = types.LiveConnectConfig(
                response_modalities=["AUDIO"],
                system_instruction=OWNER.format(behaviour=BEHAVIOUR[MODE]),
            )
            async with client.aio.live.connect(model=OWNER_MODEL, config=config) as owner:

                async def hear_bot() -> None:
                    n = 0
                    async for msg in bot:
                        pcm = pcm_from(msg)
                        if pcm:
                            n += 1
                            if n == 1:
                                print("sim hears the agent", flush=True)
                            heard.extend(pcm)
                            to_owner.extend(down.resample_chunk(np.frombuffer(pcm, dtype=np.int16)).tobytes())

                async def feed_owner() -> None:
                    # A phone line never stops sending: silence between words is what ends a turn.
                    while True:
                        chunk = bytes(to_owner[:640])
                        del to_owner[:640]
                        chunk += b"\x00" * (640 - len(chunk))
                        await owner.send_realtime_input(audio=types.Blob(data=chunk, mime_type="audio/pcm;rate=16000"))
                        await asyncio.sleep(0.02)

                async def speak() -> None:
                    while True:
                        async for m in owner.receive():
                            if m.server_content and m.server_content.turn_complete:
                                print("owner turn done", flush=True)
                            if m.data:
                                to_bot.extend(down_owner.resample_chunk(np.frombuffer(m.data, dtype=np.int16)).tobytes())

                talk = asyncio.create_task(speak())
                # Real people say hello as they pick up, on top of the caller's first words.
                await owner.send_realtime_input(text="(You just picked up. Say only: Hello, Koski Plumbing?)")
                feed = asyncio.create_task(feed_owner())
                try:
                    await hear_bot()
                finally:
                    talk.cancel()
                    feed.cancel()

        feeder = asyncio.create_task(pump())
        try:
            await asyncio.wait_for(run_owner(), timeout=100)
        except (websockets.ConnectionClosed, TimeoutError) as e:
            print(f"sim ended: {type(e).__name__}")
        finally:
            done.set()
            feeder.cancel()
    if os.getenv("SIM_WAV"):
        import wave

        with wave.open(os.environ["SIM_WAV"], "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(IN_RATE)
            w.writeframes(bytes(heard))
    print(f"sim {MODE} finished, heard {len(heard) / 2 / IN_RATE:.1f}s of agent audio")


asyncio.run(main())
