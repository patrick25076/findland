"""First-audio time of the candidate live models, three runs each. Run: see README.md."""

import asyncio
import os
import sys
import time

from dotenv import load_dotenv
from google import genai
from google.genai import types

MODELS = sys.argv[1:] or [
    "gemini-4-live",
    "gemini-3.8-live",
    "gemini-3.1-flash-live-preview",
    "gemini-2.5-flash-native-audio-latest",
]
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env.local"), override=True)
RUNS = 3
LIMIT_S = 15


async def one(client: genai.Client, model: str) -> tuple[float, float] | str:
    config = types.LiveConnectConfig(
        response_modalities=["AUDIO"],
        system_instruction="You are on a phone call. Answer in one short sentence.",
    )
    t0 = time.perf_counter()
    try:
        async with asyncio.timeout(LIMIT_S):
            async with client.aio.live.connect(model=model, config=config) as session:
                connected = time.perf_counter()
                await session.send_realtime_input(text="Say hello and that you are an AI assistant.")
                async for msg in session.receive():
                    if msg.data:
                        return connected - t0, time.perf_counter() - connected
        return "no audio"
    except TimeoutError:
        return f"no audio in {LIMIT_S}s"
    except Exception as e:
        return f"error {type(e).__name__}: {str(e)[:90]}"


async def main() -> None:
    client = genai.Client(api_key=os.environ.get("GOOGLE_API_KEY") or os.environ["GEMINI_API_KEY"])
    for model in MODELS:
        out = []
        for _ in range(RUNS):
            r = await one(client, model)
            out.append(r if isinstance(r, str) else f"connect {r[0]:.2f}s first audio {r[1]:.2f}s")
        print(f"{model}: " + " | ".join(out), flush=True)


asyncio.run(main())
