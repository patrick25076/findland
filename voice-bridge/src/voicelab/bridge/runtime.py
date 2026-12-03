
from __future__ import annotations

import importlib
import pkgutil
from collections.abc import AsyncIterator, Callable, Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, ClassVar, Protocol, cast, runtime_checkable

from voicelab.audio import GEMINI_IN_RATE, GEMINI_OUT_RATE

if TYPE_CHECKING:
    from voicelab.lanes._activity import SpeechDetectorFactory
    from voicelab.tools import ToolDef


@dataclass(frozen=True)
class AudioOut:

    pcm: bytes
    rate: int = GEMINI_OUT_RATE


@dataclass(frozen=True)
class Interrupted:
    pass


@dataclass(frozen=True)
class Transcript:
    text: str
    role: str
    final: bool


@dataclass(frozen=True)
class ToolCall:

    name: str
    args: dict
    id: str


@dataclass(frozen=True)
class TurnComplete:
    pass


@dataclass(frozen=True)
class RuntimeClosed:
    reason: str | None = None


@dataclass(frozen=True)
class RuntimeError_:

    message: str


RuntimeEvent = (
    AudioOut | Interrupted | Transcript | ToolCall | TurnComplete | RuntimeClosed | RuntimeError_
)


@dataclass
class RuntimeConfig:

    model: str
    system_instruction: str
    voice: str | None
    greeting: str | None
    api_key: str | None = None
    temperature: float | None = None
    session_resumption: bool = True
    tools: tuple[ToolDef, ...] = ()
    tool_audio: str = "pass"
    on_transcript: Callable[[str, str, bool], None] | None = None
    on_caller_speech_start: Callable[[], None] | None = None
    on_call_end: Callable[..., Any] | None = None
    idle_prompt: str | None = None
    idle_farewell: str | None = None
    farewell_pattern: str | None = None
    claims: tuple[tuple[str, ...], ...] = ()
    claim_correction: str | None = None
    claim_no_tool_correction: str | None = None
    claim_grace_s: float = 1.5
    repeat_correction: str | None = None
    repeat_after: int = 3
    tool_failed_note: str | None = None
    stall_nudge: str | None = None
    missed_answer_s: float = 3.0
    inject_hold_s: float = 6.0
    inject_hold_short_s: float = 1.5
    inject_quiet_s: float = 0.8
    stall_recover_after: int = 2
    transfer_number: str | None = None
    stall_transfer_after_s: float = 3.0
    verify_rules: Mapping[str, Mapping[str, str]] | None = None
    language: str = ""
    vad_start: str | None = None
    vad_end: str | None = None
    vad_silence_ms: int | None = None
    vad_prefix_ms: int | None = None
    client_vad_factory: SpeechDetectorFactory | None = None
    claim_refuse_end: bool = True
    max_questions_per_turn: int = 1
    burst_cut: bool = True
    barge_in_confirm: bool = False
    burst_correction: str | None = None
    burst_late_correction: str | None = None
    burst_correction_send: bool = False
    burst_joins: str | None = None
    burst_ignore: str | None = None
    on_turn: Callable[[list[tuple[str, str]]], str | None] | None = None
    turn_watch_delay_s: float = 3.0
    turn_watch_max: int = 4
    post_tool_stall_s: float = 3.0
    post_tool_stall_text: str | None = None
    mid_speech_stall_s: float = 2.5
    mid_speech_stall_text: str | None = None
    shadow_languages: tuple[str, ...] = ()


@runtime_checkable
class RealtimeRuntime(Protocol):

    name: ClassVar[str]
    input_rate: int
    output_rate: int

    async def start(self) -> None:
        ...

    async def send_audio(self, pcm16_16k: bytes) -> None:
        ...

    async def send_text(self, text: str) -> None:
        ...

    async def send_tool_result(self, call_id: str, name: str, result: Mapping[str, Any]) -> None:
        ...

    def events(self) -> AsyncIterator[RuntimeEvent]:
        ...

    async def aclose(self) -> None:
        ...


RuntimeFactory = Callable[[RuntimeConfig], RealtimeRuntime]

_LANE_FACTORIES: dict[str, str] = {
    "direct": "voicelab.lanes.direct:build_runtime",
    "adk": "voicelab.lanes.adk:build_runtime",
}
_FACTORY_ATTR = "build_runtime"

RUNTIME_INPUT_RATE = GEMINI_IN_RATE
RUNTIME_OUTPUT_RATE = GEMINI_OUT_RATE


def register_runtime(lane: str, target: str) -> None:
    _LANE_FACTORIES[lane] = target


def known_lanes() -> list[str]:
    names = set(_LANE_FACTORIES)
    try:
        lanes_pkg = importlib.import_module("voicelab.lanes")
        paths = list(getattr(lanes_pkg, "__path__", []))
        names.update(m.name for m in pkgutil.iter_modules(paths) if not m.name.startswith("_"))
    except ImportError:  # pragma: no cover - the package is part of this wheel
        pass
    return sorted(names)


def bridges_audio(lane: str) -> bool:
    return lane in known_lanes()


_AVAILABILITY_HOOK = "check_available"


def get_runtime(lane: str) -> RuntimeFactory:
    target = _LANE_FACTORIES.get(lane, f"voicelab.lanes.{lane}:{_FACTORY_ATTR}")
    module_name, _, attr = target.partition(":")
    try:
        module = importlib.import_module(module_name)
    except ImportError as exc:
        raise ValueError(
            f"lane {lane!r} is not available: cannot import {module_name} ({exc}). "
            f"known lanes: {known_lanes()}"
        ) from exc
    check = getattr(module, _AVAILABILITY_HOOK, None)
    if callable(check):
        try:
            check()
        except ImportError as exc:
            raise ValueError(
                f"lane {lane!r} is not available: {exc}. known lanes: {known_lanes()}"
            ) from exc
    factory = getattr(module, attr, None)
    if not callable(factory):
        raise ValueError(
            f"lane {lane!r}: {module_name} must expose a callable "
            f"{attr}(cfg: RuntimeConfig) -> RealtimeRuntime"
        )
    return cast("RuntimeFactory", factory)
