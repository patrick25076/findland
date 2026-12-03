
from __future__ import annotations

import importlib
import os
from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from typing import Any, cast

from voicelab.bridge import idle, listener
from voicelab.bridge.runtime import RuntimeConfig
from voicelab.harness.transcribe import locales_for
from voicelab.tools import ToolDef, ToolRegistry

__all__ = [
    "PROVIDER_ENV",
    "TOOL_AUDIO_POLICIES",
    "AgentSpec",
    "CallEndHook",
    "SpecError",
    "SpecProvider",
    "SpecRequest",
    "TranscriptSink",
    "load_spec_provider",
    "resolve_spec",
]

PROVIDER_ENV = "VOICELAB_SPEC_PROVIDER"
TOOL_AUDIO_POLICIES = frozenset({"pass", "hold"})

TranscriptSink = Callable[[str, str, bool], None]
CallEndHook = Callable[..., Any]


class SpecError(ValueError):
    pass


@dataclass(frozen=True)
class SpecRequest:

    tenant_id: str
    caller_number: str = ""
    call_id: str = ""
    carrier: str = ""
    lane: str = ""


@dataclass(frozen=True)
class AgentSpec:

    tenant_id: str
    system_instruction: str
    greeting: str | None
    language: str
    voice: str | None = None
    model: str | None = None
    temperature: float | None = None
    vad_start: str | None = None
    vad_end: str | None = None
    vad_silence_ms: int | None = None
    vad_prefix_ms: int | None = None
    client_vad_factory: Callable[[], Callable[[bytes], float]] | None = None
    tools: tuple[ToolDef, ...] = ()
    tool_audio: str = "pass"
    on_transcript: TranscriptSink | None = None
    on_caller_speech_start: Callable[[], None] | None = None
    on_call_end: CallEndHook | None = None
    transfer_number: str | None = None
    idle_prompt: str | None = None
    idle_farewell: str | None = None
    farewell_pattern: str | None = None
    claims: tuple[tuple[str, str], ...] | None = None
    claim_correction: str | None = None
    claim_refuse_end: bool = True
    max_questions_per_turn: int | None = None
    burst_cut: bool | None = None
    barge_in_confirm: bool | None = None
    burst_correction: str | None = None
    on_turn: Callable[[list[tuple[str, str]]], str | None] | None = None
    shadow_transcript: bool | None = None
    verify_args: Mapping[str, Mapping[str, str]] | None = None

    def __post_init__(self) -> None:
        if not self.tenant_id.strip():
            raise ValueError("AgentSpec needs a tenant_id")
        if not self.system_instruction.strip():
            raise ValueError(f"AgentSpec {self.tenant_id!r}: the system instruction is empty")
        if self.tool_audio not in TOOL_AUDIO_POLICIES:
            raise ValueError(
                f"AgentSpec {self.tenant_id!r}: tool_audio must be one of "
                f"{sorted(TOOL_AUDIO_POLICIES)}, got {self.tool_audio!r}"
            )
        tools = tuple(self.tools)
        ToolRegistry(tools)
        object.__setattr__(self, "tools", tools)

    def tool_names(self) -> tuple[str, ...]:
        return tuple(tool.name for tool in self.tools)

    def apply(self, cfg: RuntimeConfig, *, keep_model: bool = False) -> RuntimeConfig:
        return replace(
            cfg,
            model=cfg.model if keep_model or not self.model else self.model,
            system_instruction=self.system_instruction,
            greeting=self.greeting,
            voice=self.voice or cfg.voice,
            temperature=cfg.temperature if self.temperature is None else self.temperature,
            vad_start=cfg.vad_start if self.vad_start is None else self.vad_start,
            vad_end=cfg.vad_end if self.vad_end is None else self.vad_end,
            vad_silence_ms=(
                cfg.vad_silence_ms if self.vad_silence_ms is None else self.vad_silence_ms
            ),
            vad_prefix_ms=cfg.vad_prefix_ms if self.vad_prefix_ms is None else self.vad_prefix_ms,
            client_vad_factory=self.client_vad_factory or cfg.client_vad_factory,
            tools=self.tools,
            tool_audio=self.tool_audio,
            on_transcript=self.on_transcript,
            on_caller_speech_start=self.on_caller_speech_start,
            on_call_end=self.on_call_end,
            transfer_number=self.transfer_number,
            idle_prompt=_pick(self.idle_prompt, idle.idle_prompt(self.language)),
            idle_farewell=_pick(self.idle_farewell, idle.idle_farewell(self.language)),
            farewell_pattern=_pick(self.farewell_pattern, idle.farewell_pattern(self.language)),
            claims=(
                tuple(
                    (c.tool, c.pattern, c.requires) if c.requires else (c.tool, c.pattern)
                    for c in listener.claims_for(self.language)
                )
                if self.claims is None
                else tuple(self.claims)
            ),
            claim_correction=_pick(self.claim_correction, listener.correction_for(self.language)),
            claim_no_tool_correction=(
                None
                if self.claim_correction == ""
                else listener.no_tool_correction_for(self.language)
            ),
            repeat_correction=(
                None
                if self.claim_correction == ""
                else listener.repeat_correction_for(self.language)
            ),
            tool_failed_note=(
                None
                if self.claim_correction == ""
                else listener.tool_failed_note_for(self.language)
            ),
            stall_nudge=(
                None if self.claim_correction == "" else listener.stall_nudge_for(self.language)
            ),
            verify_rules=self.verify_args,
            language=self.language,
            claim_refuse_end=self.claim_refuse_end,
            max_questions_per_turn=(
                1 if self.max_questions_per_turn is None else int(self.max_questions_per_turn)
            ),
            burst_correction_send=(
                (os.getenv("VOICELAB_BURST_CORRECTION") or "0").strip().lower()
                not in {"0", "false", "no", "off"}
            ),
            burst_cut=(
                (os.getenv("VOICELAB_BURST_CUT") or "0").strip().lower()
                not in {"0", "false", "no", "off"}
                if self.burst_cut is None
                else bool(self.burst_cut)
            ),
            barge_in_confirm=(
                True if self.barge_in_confirm is None else bool(self.barge_in_confirm)
            ),
            burst_correction=_pick(
                self.burst_correction, listener.burst_correction_for(self.language)
            ),
            burst_late_correction=(
                None
                if self.burst_correction == ""
                else listener.burst_late_correction_for(self.language)
            ),
            burst_joins=listener.question_joins_for(self.language),
            burst_ignore=listener.question_ignore_for(self.language),
            on_turn=self.on_turn,
            post_tool_stall_text=listener.stall_text_for(self.language, "post_tool"),
            mid_speech_stall_text=listener.stall_text_for(self.language, "mid_speech"),
            shadow_languages=(
                () if self.shadow_transcript is False else tuple(locales_for([self.language]))
            ),
        )


def _pick(own: str | None, default: str | None) -> str | None:
    if own is None:
        return default
    return own or None


@dataclass(frozen=True)
class TenantEntry:

    provider: str
    tenant_id: str
    ok: bool
    reason: str = ""
    language: str = ""
    model: str | None = None
    voice: str | None = None
    tools: tuple[str, ...] = ()
    greeting: bool = False


def list_spec_tenants(target: str | None = None) -> list[TenantEntry]:
    raw = ((os.getenv(PROVIDER_ENV) or "") if target is None else target).strip()
    entries: list[TenantEntry] = []
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        module_name, _, attr = part.partition(":")
        try:
            module = importlib.import_module(module_name)
            provider = getattr(module, attr)
            names = list(getattr(module, "list_tenants", lambda: ())())
        except Exception as exc:
            entries.append(TenantEntry(part, "", False, f"{type(exc).__name__}: {exc}"))
            continue
        for tenant_id in names:
            entries.append(_dry_build(part, provider, str(tenant_id)))
    return entries


def _dry_build(provider_name: str, provider: SpecProvider, tenant_id: str) -> TenantEntry:
    try:
        spec = provider(SpecRequest(tenant_id=tenant_id, call_id="dry-run", caller_number=""))
    except SpecError as exc:
        return TenantEntry(provider_name, tenant_id, False, str(exc))
    except Exception as exc:
        return TenantEntry(provider_name, tenant_id, False, f"{type(exc).__name__}: {exc}")
    return TenantEntry(
        provider_name,
        tenant_id,
        True,
        "",
        language=spec.language,
        model=spec.model,
        voice=spec.voice,
        tools=spec.tool_names(),
        greeting=bool((spec.greeting or "").strip()),
    )


SpecProvider = Callable[[SpecRequest], AgentSpec]


def load_spec_provider(target: str | None = None) -> SpecProvider | None:
    raw = (os.getenv(PROVIDER_ENV) or "") if target is None else target
    raw = raw.strip()
    if not raw:
        return None
    if "," in raw:
        providers = [load_spec_provider(part) for part in raw.split(",") if part.strip()]
        chain = [p for p in providers if p is not None]

        def composite(request: SpecRequest) -> AgentSpec:
            reasons: list[str] = []
            for provider in chain:
                try:
                    return provider(request)
                except SpecError as exc:
                    reasons.append(str(exc))
            raise SpecError(
                f"no provider claims tenant {request.tenant_id!r}: " + " | ".join(reasons)
            )

        return composite
    module_name, sep, attr = raw.partition(":")
    if not sep or not module_name or not attr:
        raise SpecError(f"{PROVIDER_ENV} must be module:attr, got {raw!r}")
    try:
        module = importlib.import_module(module_name)
    except Exception as exc:
        raise SpecError(f"{PROVIDER_ENV}: cannot import {module_name!r}: {exc}") from exc
    provider = getattr(module, attr, None)
    if not callable(provider):
        raise SpecError(f"{PROVIDER_ENV}: {module_name} has no callable {attr!r}")
    return cast(SpecProvider, provider)


def resolve_spec(request: SpecRequest, provider: SpecProvider | None = None) -> AgentSpec:
    if provider is None:
        provider = load_spec_provider()
    if provider is None:
        raise SpecError(
            f"tenant {request.tenant_id!r} was asked for but no spec provider is "
            f"configured ({PROVIDER_ENV} is unset)"
        )
    try:
        spec = provider(request)
    except SpecError:
        raise
    except Exception as exc:
        raise SpecError(
            f"spec provider failed for tenant {request.tenant_id!r}: {type(exc).__name__}: {exc}"
        ) from exc
    if not isinstance(spec, AgentSpec):
        raise SpecError(
            f"spec provider returned {type(spec).__name__} for tenant "
            f"{request.tenant_id!r}, not an AgentSpec"
        )
    return spec
