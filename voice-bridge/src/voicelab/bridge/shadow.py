
from __future__ import annotations

import asyncio
import base64
import contextlib
import json
import logging
import time
from collections.abc import Callable
from typing import Any

from voicelab.harness import transcribe

logger = logging.getLogger(__name__)

__all__ = ["ShadowTranscriber", "enabled"]

CHUNK_MS = 100
FINAL_WINDOW_S = 2.5


def enabled() -> bool:
    import os

    flag = (os.getenv("VOICELAB_SHADOW_TRANSCRIPT") or "1").strip().lower()
    if flag in {"0", "false", "no", "off"}:
        return False
    return transcribe.enabled() and transcribe._api_key() is not None


class ShadowTranscriber:

    def __init__(
        self,
        languages: list[str] | tuple[str, ...],
        on_line: Callable[[str], None],
        *,
        rate: int = 16000,
        model: str | None = None,
        url: str | None = None,
        api_key: str | None = None,
    ) -> None:
        self.languages = [str(x) for x in languages if str(x).strip()]
        self.on_line = on_line
        self.rate = int(rate)
        self.model = model or transcribe._model()
        self._url = url
        self._api_key = api_key
        self._ws: Any = None
        self._queue: asyncio.Queue[bytes | None] = asyncio.Queue()
        self._writer: asyncio.Task[None] | None = None
        self._reader: asyncio.Task[None] | None = None
        self._final_event = asyncio.Event()
        self._speech_end_at: float | None = None
        self._last_final_at: float | None = None
        self.lines = 0
        self.errors = 0
        self.audio_s = 0.0
        self.alive = False


    async def start(self, timeout_s: float = 8.0) -> bool:
        from websockets.asyncio.client import connect

        endpoint = self._url or transcribe._url()
        key = self._api_key or transcribe._api_key() or ""
        if "?" not in endpoint and key:
            endpoint = f"{endpoint}?key={key}"
        model_id = self.model if self.model.startswith("models/") else f"models/{self.model}"
        setup = {
            "setup": {
                "model": model_id,
                "generationConfig": {"responseModalities": ["TEXT"]},
                "inputAudioTranscription": {"languageCodes": list(self.languages)},
            }
        }
        try:
            self._ws = await asyncio.wait_for(connect(endpoint, max_size=None), timeout=timeout_s)
            await self._ws.send(json.dumps(setup))
            first = json.loads(await asyncio.wait_for(self._ws.recv(), timeout=timeout_s))
            if "setupComplete" not in first:
                raise RuntimeError(f"setup refused: {str(first)[:200]}")
        except Exception as exc:
            self.errors += 1
            logger.warning("shadow transcriber not started: %s: %s", type(exc).__name__, exc)
            with contextlib.suppress(Exception):
                if self._ws is not None:
                    await self._ws.close()
            self._ws = None
            return False
        self.alive = True
        self._reader = asyncio.create_task(self._read(), name="vl-shadow-reader")
        self._writer = asyncio.create_task(self._write(), name="vl-shadow-writer")
        logger.info("shadow transcriber %s listening (%s)", self.model, ",".join(self.languages))
        return True

    def feed(self, pcm: bytes) -> None:
        if self.alive and pcm:
            self._queue.put_nowait(pcm)

    def mark_speech_end(self) -> None:
        self._speech_end_at = time.monotonic()

    async def settle(self, max_wait_s: float = 1.0) -> None:
        if not self.alive or self._speech_end_at is None:
            return
        due = self._last_final_at is None or self._last_final_at <= self._speech_end_at
        if not due or time.monotonic() - self._speech_end_at > FINAL_WINDOW_S:
            return
        self._final_event.clear()
        with contextlib.suppress(TimeoutError, asyncio.TimeoutError):
            await asyncio.wait_for(self._final_event.wait(), timeout=max_wait_s)

    async def close(self, tail_s: float = 1.5) -> None:
        if self._ws is None:
            return
        self.alive = False
        self._queue.put_nowait(None)
        if self._writer is not None:
            with contextlib.suppress(Exception):
                await asyncio.wait_for(self._writer, timeout=tail_s + 2.0)
        if self._reader is not None:
            with contextlib.suppress(Exception):
                await asyncio.wait_for(asyncio.shield(self._reader), timeout=tail_s)
            self._reader.cancel()
            with contextlib.suppress(BaseException):
                await self._reader
        with contextlib.suppress(Exception):
            await self._ws.close()
        self._ws = None

    def stats(self) -> dict[str, Any]:
        return {
            "model": self.model,
            "lines": self.lines,
            "errors": self.errors,
            "audio_s": round(self.audio_s, 1),
        }


    async def _write(self) -> None:
        step = int(self.rate * CHUNK_MS / 1000) * 2
        buf = bytearray()
        try:
            while True:
                item = await self._queue.get()
                if item is None:
                    break
                buf += item
                while len(buf) >= step:
                    chunk = bytes(buf[:step])
                    del buf[:step]
                    await self._send_audio(chunk)
            if buf:
                await self._send_audio(bytes(buf))
            await self._ws.send(json.dumps({"realtimeInput": {"audioStreamEnd": True}}))
        except Exception as exc:
            self.errors += 1
            self.alive = False
            logger.warning("shadow transcriber stopped writing: %s: %s", type(exc).__name__, exc)

    async def _send_audio(self, chunk: bytes) -> None:
        await self._ws.send(
            json.dumps(
                {
                    "realtimeInput": {
                        "audio": {
                            "mimeType": f"audio/pcm;rate={self.rate}",
                            "data": base64.b64encode(chunk).decode("ascii"),
                        }
                    }
                }
            )
        )
        self.audio_s += len(chunk) / (self.rate * 2)

    async def _read(self) -> None:
        try:
            async for raw in self._ws:
                try:
                    msg = json.loads(raw)
                except ValueError:
                    continue
                content = msg.get("serverContent") or {}
                final = content.get("inputTranscription")
                if isinstance(final, dict) and str(final.get("text") or "").strip():
                    text = str(final["text"]).strip()
                    self.lines += 1
                    self._last_final_at = time.monotonic()
                    self._final_event.set()
                    try:
                        self.on_line(text)
                    except Exception:
                        logger.exception("shadow on_line failed")
                if msg.get("goAway"):
                    logger.info("shadow transcriber: goAway")
                    return
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            self.errors += 1
            logger.warning("shadow transcriber stopped reading: %s: %s", type(exc).__name__, exc)
        finally:
            self.alive = False
