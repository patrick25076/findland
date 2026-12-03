
from __future__ import annotations

import asyncio
import base64
import contextlib
import json
import logging
import os
import re
import time
import wave
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

__all__ = [
    "DEFAULT_MODEL",
    "assign_roles",
    "enabled",
    "merge_lines",
    "read_channels",
    "read_transcript",
    "stream_channel",
    "transcribe_recording",
    "transcript_path",
    "write_transcript",
]

DEFAULT_MODEL = "gemini-3.5-transcribe-live"
LIVE_URL = (
    "wss://generativelanguage.googleapis.com/ws/"
    "google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent"
)
LAG_S = 1.2
CHUNK_MS = 100
DEFAULT_PACE = 4.0
LOCALES = {
    "ro": "ro-RO",
    "en": "en-GB",
    "nl": "nl-NL",
    "fr": "fr-FR",
    "de": "de-DE",
    "es": "es-ES",
    "it": "it-IT",
    "pt": "pt-PT",
    "hu": "hu-HU",
    "pl": "pl-PL",
    "tr": "tr-TR",
    "uk": "uk-UA",
    "ar": "ar-XA",
}


def enabled() -> bool:
    raw = (os.getenv("VOICELAB_TRANSCRIBE") or "1").strip().lower()
    return raw not in {"0", "false", "no", "off"}


def _api_key() -> str | None:
    return (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip() or None


def _model() -> str:
    return (os.getenv("VOICELAB_TRANSCRIBE_MODEL") or DEFAULT_MODEL).strip()


def _url() -> str:
    return (os.getenv("VOICELAB_TRANSCRIBE_URL") or LIVE_URL).strip()


def _pace() -> float:
    try:
        return max(0.5, float(os.getenv("VOICELAB_TRANSCRIBE_PACE") or DEFAULT_PACE))
    except ValueError:
        return DEFAULT_PACE


def locales_for(languages: Any) -> list[str]:
    out: list[str] = []
    for lang in languages or []:
        code = str(lang).strip()
        if not code:
            continue
        out.append(LOCALES.get(code.lower()[:2], code) if "-" not in code else code)
    return out


def read_channels(path: Path) -> tuple[int, list[bytes]]:
    with wave.open(str(path), "rb") as wav:
        rate = wav.getframerate()
        channels = wav.getnchannels()
        width = wav.getsampwidth()
        frames = wav.readframes(wav.getnframes())
    if width != 2:
        raise ValueError(f"{path.name}: {width * 8}-bit samples, expected 16")
    if channels == 1:
        return rate, [frames]
    out = [bytearray() for _ in range(channels)]
    step = 2 * channels
    for i in range(0, len(frames) - step + 1, step):
        for ch in range(channels):
            out[ch] += frames[i + 2 * ch : i + 2 * ch + 2]
    return rate, [bytes(b) for b in out]


async def stream_channel(
    pcm: bytes,
    rate: int,
    *,
    languages: list[str],
    model: str | None = None,
    url: str | None = None,
    api_key: str | None = None,
    pace: float | None = None,
    tail_s: float = 3.0,
) -> list[dict[str, Any]]:
    from websockets.asyncio.client import connect

    model_id = model or _model()
    key = api_key or _api_key() or ""
    endpoint = url or _url()
    if "?" not in endpoint and key:
        endpoint = f"{endpoint}?key={key}"
    speed = pace or _pace()
    setup = {
        "setup": {
            "model": model_id if model_id.startswith("models/") else f"models/{model_id}",
            "generationConfig": {"responseModalities": ["TEXT"]},
            "inputAudioTranscription": {"languageCodes": list(languages)},
        }
    }
    lines: list[dict[str, Any]] = []
    sent_s = 0.0
    step = int(rate * CHUNK_MS / 1000) * 2

    async with connect(endpoint, max_size=None) as ws:
        await ws.send(json.dumps(setup))
        first = json.loads(await asyncio.wait_for(ws.recv(), timeout=20))
        if "setupComplete" not in first:
            raise RuntimeError(f"transcription setup refused: {str(first)[:200]}")

        async def reader() -> None:
            nonlocal lines
            async for raw in ws:
                try:
                    msg = json.loads(raw)
                except ValueError:
                    continue
                content = msg.get("serverContent") or {}
                final = content.get("inputTranscription")
                if isinstance(final, dict) and final.get("text"):
                    lines.append(
                        {"at_s": round(max(0.0, sent_s - LAG_S), 1), "text": str(final["text"])}
                    )
                if msg.get("goAway"):
                    return

        reading = asyncio.create_task(reader(), name="transcribe-reader")
        try:
            for off in range(0, len(pcm), step):
                chunk = pcm[off : off + step]
                await ws.send(
                    json.dumps(
                        {
                            "realtimeInput": {
                                "audio": {
                                    "mimeType": f"audio/pcm;rate={rate}",
                                    "data": base64.b64encode(chunk).decode("ascii"),
                                }
                            }
                        }
                    )
                )
                sent_s += len(chunk) / (rate * 2)
                await asyncio.sleep(CHUNK_MS / 1000 / speed)
            await ws.send(json.dumps({"realtimeInput": {"audioStreamEnd": True}}))
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(asyncio.shield(reading), timeout=tail_s)
        finally:
            reading.cancel()
            with_exc = asyncio.gather(reading, return_exceptions=True)
            await with_exc
    return lines


def _words(text: str) -> set[str]:
    return {w for w in re.sub(r"[^a-z0-9]+", " ", text.lower()).split() if len(w) >= 4}


def assign_roles(channels: list[list[dict[str, Any]]], assistant_text: str) -> list[str]:
    if len(channels) == 1:
        return ["mixed"]
    reference = _words(assistant_text)
    scores = [len(reference & _words(" ".join(line["text"] for line in ch))) for ch in channels]
    best = max(range(len(channels)), key=lambda i: (scores[i], -i))
    return ["assistant" if i == best else "user" for i in range(len(channels))]


def merge_lines(channels: list[list[dict[str, Any]]], roles: list[str]) -> list[dict[str, Any]]:
    merged = [
        {"at_s": float(line["at_s"]), "role": roles[i], "text": line["text"]}
        for i, ch in enumerate(channels)
        for line in ch
    ]
    merged.sort(key=lambda line: line["at_s"])
    return merged


async def transcribe_recording(
    path: Path,
    *,
    languages: list[str],
    assistant_text: str = "",
    streamer: Any | None = None,
) -> dict[str, Any]:
    if not enabled():
        return {"skipped": "VOICELAB_TRANSCRIBE=0"}
    if streamer is None and not _api_key():
        return {"skipped": "no GEMINI_API_KEY for the transcription"}
    began = time.monotonic()
    try:
        rate, channels = read_channels(Path(path))
    except Exception as exc:
        return {"error": f"could not read {Path(path).name}: {exc}"}
    if not any(channels):
        return {"skipped": "the recording is empty"}
    locales = locales_for(languages) or ["ro-RO"]
    stream = streamer or stream_channel
    try:
        results = await asyncio.gather(*(stream(pcm, rate, languages=locales) for pcm in channels))
    except Exception as exc:
        logger.warning("transcription failed: %s: %s", type(exc).__name__, exc)
        return {"error": f"{type(exc).__name__}: {exc}", "model": _model()}
    roles = assign_roles(list(results), assistant_text)
    return {
        "model": _model(),
        "rate": rate,
        "channels": roles,
        "lines": merge_lines(list(results), roles),
        "took_ms": round((time.monotonic() - began) * 1000),
        "transcribed_at": time.time(),
    }


def transcript_path(directory: Path, call_id: str) -> Path:
    safe = re.sub(r"[^A-Za-z0-9_.-]+", "_", call_id)[:120]
    return Path(directory) / "transcripts" / f"transcript-{safe}.json"


def write_transcript(directory: Path, call_id: str, transcript: dict[str, Any]) -> Path:
    path = transcript_path(directory, call_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(transcript, indent=2, ensure_ascii=False, default=str), encoding="utf-8"
    )
    return path


def read_transcript(directory: Path, call_id: str) -> dict[str, Any] | None:
    try:
        data = json.loads(transcript_path(directory, call_id).read_text(encoding="utf-8"))
    except Exception:
        return None
    return data if isinstance(data, dict) else None
