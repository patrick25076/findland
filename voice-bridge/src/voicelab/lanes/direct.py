
from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import re
import time
from collections.abc import AsyncIterator, Callable, Mapping
from typing import Any, ClassVar

from google import genai
from google.genai import types

from voicelab.bridge.runtime import (
    RUNTIME_INPUT_RATE,
    RUNTIME_OUTPUT_RATE,
    AudioOut,
    Interrupted,
    RealtimeRuntime,
    RuntimeClosed,
    RuntimeConfig,
    RuntimeError_,
    RuntimeEvent,
    ToolCall,
    Transcript,
    TurnComplete,
)
from voicelab.lanes._activity import ActivityBoundary, ClientActivity

log = logging.getLogger(__name__)

DEFAULT_MODEL = "gemini-4-live"

VAD_ENV = {
    "vad_start": "VOICELAB_GEMINI_VAD_START",
    "vad_end": "VOICELAB_GEMINI_VAD_END",
    "vad_silence_ms": "VOICELAB_GEMINI_VAD_SILENCE_MS",
    "vad_prefix_ms": "VOICELAB_GEMINI_VAD_PREFIX_MS",
}

API_KEY_ENV_VARS = ("GEMINI_API_KEY", "GOOGLE_API_KEY")

_MIME_RATE = re.compile(r"rate=(\d+)")

CONNECT_TIMEOUT_S = 20.0
RECONNECT_ATTEMPTS = 3
RECONNECT_BACKOFF_S = 0.5

_SEND_TRACE_EVERY = 100

_GEMINI_3X_LIVE = re.compile(r"gemini-[3-9](?:\.\d+)?[-.]", re.IGNORECASE)
_TAKES_THINKING_LEVEL = re.compile(r"gemini-[4-9](?:\.\d+)?[-.]", re.IGNORECASE)


def _resolve_api_key(cfg: RuntimeConfig) -> str:
    if cfg.api_key:
        return cfg.api_key
    for name in API_KEY_ENV_VARS:
        value = os.environ.get(name)
        if value:
            return value
    raise ValueError(
        f"direct lane needs an AI Studio API key: set {' or '.join(API_KEY_ENV_VARS)} "
        "or RuntimeConfig.api_key"
    )


def vad_settings(cfg: RuntimeConfig) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for field, env in VAD_ENV.items():
        value: Any = getattr(cfg, field, None)
        if value is None:
            raw = os.environ.get(env, "").strip()
            value = raw or None
        if value is None:
            continue
        if field in ("vad_start", "vad_end"):
            level = str(value).strip().lower()
            if level in ("low", "high"):
                out[field] = level
        else:
            try:
                out[field] = int(value)
            except (TypeError, ValueError):
                continue
    return out


def _activity_detection(settings: Mapping[str, Any]) -> types.AutomaticActivityDetection | None:
    if not settings:
        return None
    start = settings.get("vad_start")
    end = settings.get("vad_end")
    return types.AutomaticActivityDetection(
        start_of_speech_sensitivity=(
            None
            if start is None
            else types.StartSensitivity.START_SENSITIVITY_HIGH
            if start == "high"
            else types.StartSensitivity.START_SENSITIVITY_LOW
        ),
        end_of_speech_sensitivity=(
            None
            if end is None
            else types.EndSensitivity.END_SENSITIVITY_HIGH
            if end == "high"
            else types.EndSensitivity.END_SENSITIVITY_LOW
        ),
        silence_duration_ms=settings.get("vad_silence_ms"),
        prefix_padding_ms=settings.get("vad_prefix_ms"),
    )


def _modalities(details: Any) -> list[dict[str, Any]] | None:
    if not details:
        return None
    out: list[dict[str, Any]] = []
    for entry in details:
        modality = getattr(entry, "modality", None)
        out.append(
            {
                "modality": getattr(modality, "name", None) or str(modality or ""),
                "token_count": getattr(entry, "token_count", None),
            }
        )
    return out or None


def _rate_from_mime(mime_type: str | None, default: int) -> int:
    if mime_type:
        match = _MIME_RATE.search(mime_type)
        if match:
            return int(match.group(1))
    return default


def describe_server_message(msg: Any) -> str:
    try:
        bits: list[str] = []
        if getattr(msg, "setup_complete", None) is not None:
            bits.append("setup_complete")
        content = getattr(msg, "server_content", None)
        if content is not None:
            if content.interrupted:
                bits.append("interrupted")
            heard = content.input_transcription
            if heard is not None and heard.text:
                bits.append(f"in_tx={heard.text!r}{'/final' if heard.finished else ''}")
            said = content.output_transcription
            if said is not None and said.text:
                bits.append(f"out_tx={said.text!r}{'/final' if said.finished else ''}")
            turn = content.model_turn
            parts = turn.parts if turn is not None else None
            audio = sum(
                len(p.inline_data.data or b"") for p in (parts or ()) if p.inline_data is not None
            )
            if audio:
                bits.append(f"audio={audio}B")
            for name in ("generation_complete", "turn_complete"):
                if getattr(content, name, None):
                    bits.append(name)
        if getattr(msg, "tool_call", None) is not None:
            bits.append("tool_call")
        go_away = getattr(msg, "go_away", None)
        if go_away is not None:
            bits.append(f"go_away={go_away.time_left}")
        if getattr(msg, "session_resumption_update", None) is not None:
            bits.append("resumption_update")
        usage = getattr(msg, "usage_metadata", None)
        if usage is not None:
            bits.append(f"usage={getattr(usage, 'total_token_count', None)}")
        if bits:
            return " ".join(bits)
        dump = getattr(msg, "model_dump", None)
        fields = dump(exclude_none=True) if callable(dump) else None
        present = sorted(fields) if isinstance(fields, dict) else []
        return f"other({', '.join(present) or 'all-none'})"
    except Exception as exc:
        return f"<undescribable {type(msg).__name__}: {type(exc).__name__}: {exc}>"


class GeminiDirectRuntime:

    name: ClassVar[str] = "direct"

    def __init__(
        self,
        cfg: RuntimeConfig,
        *,
        connect_timeout_s: float = CONNECT_TIMEOUT_S,
        reconnect_attempts: int = RECONNECT_ATTEMPTS,
        client: Any | None = None,
    ) -> None:
        self.cfg = cfg
        self.input_rate = RUNTIME_INPUT_RATE
        self.output_rate = RUNTIME_OUTPUT_RATE
        self._connect_timeout_s = connect_timeout_s
        self._reconnect_attempts = reconnect_attempts
        self._input_mime = f"audio/pcm;rate={self.input_rate}"

        self._client = client if client is not None else genai.Client(
            api_key=_resolve_api_key(cfg), http_options=types.HttpOptions(api_version="v1beta")
        )

        self._cm: Any | None = None
        self._session: Any | None = None
        self._closing = False

        self._resumption_handle: str | None = None

        self.reconnects = 0
        self.go_aways = 0
        self.vad = vad_settings(cfg)
        self._activity: ClientActivity | None = None
        self.trace: Callable[..., Any] | None = None
        self.send_failures = 0
        self.audio_chunks_sent = 0
        self.audio_bytes_sent = 0


    def _live_config(self, handle: str | None) -> types.LiveConnectConfig:
        speech: types.SpeechConfig | None = None
        if self.cfg.voice:
            speech = types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=self.cfg.voice)
                )
            )

        resumption: types.SessionResumptionConfig | None = None
        if self.cfg.session_resumption:
            resumption = types.SessionResumptionConfig(handle=handle)

        tools: types.ToolListUnion | None = (
            [
                types.Tool(
                    function_declarations=[
                        types.FunctionDeclaration(**tool.declaration()) for tool in self.cfg.tools
                    ]
                )
            ]
            if self.cfg.tools
            else None
        )

        level = (os.environ.get("VOICELAB_THINKING") or "low").strip().upper()
        thinking: types.ThinkingConfig | None = None
        if level not in {"", "OFF", "DEFAULT"} and _TAKES_THINKING_LEVEL.match(
            self.cfg.model or DEFAULT_MODEL
        ):
            thinking = types.ThinkingConfig(thinking_level=types.ThinkingLevel(level))

        return types.LiveConnectConfig(
            thinking_config=thinking,
            response_modalities=[types.Modality.AUDIO],
            system_instruction=self.cfg.system_instruction or None,
            speech_config=speech,
            temperature=self.cfg.temperature,
            session_resumption=resumption,
            tools=tools,
            input_audio_transcription=types.AudioTranscriptionConfig(),
            output_audio_transcription=types.AudioTranscriptionConfig(),
            realtime_input_config=types.RealtimeInputConfig(
                turn_coverage=types.TurnCoverage.TURN_INCLUDES_ONLY_ACTIVITY,
                automatic_activity_detection=(
                    types.AutomaticActivityDetection(disabled=True)
                    if self.cfg.client_vad_factory is not None
                    else _activity_detection(self.vad)
                ),
            ),
        )

    async def _open(self, handle: str | None) -> None:
        if self.cfg.client_vad_factory is not None:
            vad_started = time.monotonic()
            detector = await asyncio.to_thread(self.cfg.client_vad_factory)
            self._activity = ClientActivity(detector)
            if self.trace is not None:
                self.trace("model.vad.ready", ms=round((time.monotonic() - vad_started) * 1000, 1))
        cm = self._client.aio.live.connect(
            model=self.cfg.model or DEFAULT_MODEL,
            config=self._live_config(handle),
        )
        t0 = time.monotonic()
        try:
            async with asyncio.timeout(self._connect_timeout_s):
                session = await cm.__aenter__()
        except TimeoutError as exc:
            raise TimeoutError(
                f"direct lane: Live setup did not complete in {self._connect_timeout_s:.0f}s "
                "(law #4 — a bad setup frame hangs silently rather than erroring)"
            ) from exc
        self._cm = cm
        self._session = session
        if self.trace is not None:
            self.trace(
                "model.connect",
                ms=round((time.monotonic() - t0) * 1000, 1),
                resumed=handle is not None,
                model=self.cfg.model or DEFAULT_MODEL,
                vad=(
                    ClientActivity.settings if self._activity is not None else self.vad or "default"
                ),
            )

    async def start(self) -> None:
        await self._open(handle=None)

    async def _discard_session(self) -> None:
        cm, self._cm, self._session = self._cm, None, None
        if cm is None:
            return
        with contextlib.suppress(Exception):
            await cm.__aexit__(None, None, None)

    async def _reconnect(self) -> bool:
        handle = self._resumption_handle
        await self._discard_session()
        if not self.cfg.session_resumption or not handle:
            return False
        for attempt in range(1, self._reconnect_attempts + 1):
            try:
                await self._open(handle)
            except Exception as exc:
                log.warning("direct lane: resume attempt %d failed: %s", attempt, exc)
                if self.trace is not None:
                    self.trace("model.reconnect_failed", attempt=attempt, error=repr(exc))
                await asyncio.sleep(RECONNECT_BACKOFF_S * attempt)
                continue
            self.reconnects += 1
            if self.trace is not None:
                self.trace("model.reconnect", attempt=attempt, n=self.reconnects)
            log.info("direct lane: session resumed after socket recycle (#%d)", self.reconnects)
            return True
        return False

    async def recover(self) -> bool:
        if self._closing or self._session is None:
            return False
        if not (self.cfg.session_resumption and self._resumption_handle):
            log.warning("direct lane: asked to recover with no resumption handle")
            return False
        log.warning("direct lane: recycling the session after a stall")
        if self.trace is not None:
            self.trace("model.recover")
        await self._discard_session()
        return True

    async def aclose(self) -> None:
        self._closing = True
        await self._discard_session()


    async def send_audio(self, pcm16_16k: bytes) -> None:
        session = self._session
        if session is None or self._closing or not pcm16_16k:
            return
        try:
            messages = (
                self._activity.process(pcm16_16k)
                if self._activity is not None
                else [pcm16_16k]
            )
            for message in messages:
                if isinstance(message, ActivityBoundary):
                    if self.trace is not None:
                        self.trace(f"client_vad.{message.kind}", speech_ms=message.speech_ms)
                    if message.kind == "start":
                        await session.send_realtime_input(activity_start=types.ActivityStart())
                    else:
                        await session.send_realtime_input(activity_end=types.ActivityEnd())
                else:
                    await session.send_realtime_input(
                        audio=types.Blob(data=message, mime_type=self._input_mime)
                    )
                    self.audio_chunks_sent += 1
                    self.audio_bytes_sent += len(message)
        except Exception as exc:
            self.send_failures += 1
            log.debug("direct lane: dropped %d B of caller audio: %s", len(pcm16_16k), exc)
            if self.trace is not None:
                self.trace("model.send_failure", bytes=len(pcm16_16k), error=type(exc).__name__)
            return
        if self.audio_chunks_sent % _SEND_TRACE_EVERY == 0:
            log.debug(
                "=> caller audio: %d chunks / %d B accepted, %d dropped",
                self.audio_chunks_sent,
                self.audio_bytes_sent,
                self.send_failures,
            )

    async def send_text(self, text: str) -> None:
        session = self._session
        if session is None:
            raise RuntimeError("direct lane: send_text before start()")
        if _GEMINI_3X_LIVE.match(self.cfg.model or DEFAULT_MODEL):
            await session.send_realtime_input(text=text)
            return
        await session.send_client_content(
            turns=types.Content(role="user", parts=[types.Part(text=text)]),
            turn_complete=True,
        )

    async def send_tool_result(self, call_id: str, name: str, result: Mapping[str, Any]) -> None:
        session = self._session
        if session is None:
            raise RuntimeError("direct lane: send_tool_result before start()")
        await session.send_tool_response(
            function_responses=[
                types.FunctionResponse(id=call_id or None, name=name, response=dict(result))
            ]
        )


    def _map(self, msg: types.LiveServerMessage) -> list[RuntimeEvent]:
        events: list[RuntimeEvent] = []
        trace = self.trace

        if trace is not None and getattr(msg, "setup_complete", None) is not None:
            trace("model.setup_complete")

        update = msg.session_resumption_update
        if update is not None and update.resumable and update.new_handle:
            self._resumption_handle = update.new_handle

        if msg.go_away is not None:
            self.go_aways += 1
            log.info("direct lane: GoAway, time_left=%s", msg.go_away.time_left)
            if trace is not None:
                trace("model.go_away", time_left=str(msg.go_away.time_left))

        usage = getattr(msg, "usage_metadata", None)
        if trace is not None and usage is not None:
            trace(
                "model.usage",
                total_tokens=getattr(usage, "total_token_count", None),
                in_tokens=getattr(usage, "prompt_token_count", None),
                out_tokens=getattr(usage, "response_token_count", None),
                thoughts_tokens=getattr(usage, "thoughts_token_count", None),
                in_by_modality=_modalities(getattr(usage, "prompt_tokens_details", None)),
                out_by_modality=_modalities(getattr(usage, "response_tokens_details", None)),
            )

        content = msg.server_content
        if content is not None:
            if trace is not None and getattr(content, "generation_complete", None):
                trace("model.generation_complete")
            if content.interrupted:
                events.append(Interrupted())

            heard = content.input_transcription
            if heard is not None and heard.text:
                events.append(Transcript(text=heard.text, role="user", final=bool(heard.finished)))

            said = content.output_transcription
            if said is not None and said.text:
                events.append(
                    Transcript(text=said.text, role="assistant", final=bool(said.finished))
                )

            turn = content.model_turn
            parts = turn.parts if turn is not None else None
            for part in parts or ():
                blob = part.inline_data
                if blob is not None and blob.data and (blob.mime_type or "").startswith("audio/"):
                    events.append(
                        AudioOut(
                            pcm=blob.data,
                            rate=_rate_from_mime(blob.mime_type, self.output_rate),
                        )
                    )
                elif part.text and not part.thought:
                    events.append(Transcript(text=part.text, role="assistant", final=False))

            if content.turn_complete:
                events.append(TurnComplete())

        call = msg.tool_call
        if call is not None and call.function_calls:
            for fc in call.function_calls:
                events.append(
                    ToolCall(name=fc.name or "", args=dict(fc.args or {}), id=fc.id or "")
                )

        return events

    async def events(self) -> AsyncIterator[RuntimeEvent]:
        reason: str | None = None
        while not self._closing:
            session = self._session
            if session is None:
                reason = "no session"
                break
            try:
                async for msg in session.receive():
                    if log.isEnabledFor(logging.DEBUG):
                        log.debug("<= %s", describe_server_message(msg))
                    for event in self._map(msg):
                        yield event
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                if self._closing:
                    break
                if not await self._reconnect():
                    yield RuntimeError_(f"{type(exc).__name__}: {exc}")
                    reason = f"{type(exc).__name__}: {exc}"
                    break
        yield RuntimeClosed(reason)


def build_runtime(cfg: RuntimeConfig) -> RealtimeRuntime:
    return GeminiDirectRuntime(cfg)
