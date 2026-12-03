
from __future__ import annotations

import audioop
import logging
import math
import struct
import sys
from typing import Any

logger = logging.getLogger(__name__)

ULAW_RATE = 8000
GEMINI_IN_RATE = 16000
GEMINI_OUT_RATE = 24000

SAMPLE_WIDTH = 2
CHANNELS = 1

L16_BIG_ENDIAN = True

HOST_BIG_ENDIAN = sys.byteorder == "big"


def _load_soxr() -> tuple[Any, Any, str | None]:
    try:
        import numpy
        import soxr
    except Exception as exc:  # pragma: no cover - only fires on a broken install
        return None, None, f"{type(exc).__name__}: {exc}"
    return soxr, numpy, None


_SOXR, _NP, SOXR_IMPORT_ERROR = _load_soxr()

SOXR_QUALITY = "HQ"


OUTBOUND_ONSET_MS = 80.0

OUTBOUND_BACKLOG_MEAN_MS = 42.9

INBOUND_BACKLOG_MEAN_MS = 62.8

ROUND_TRIP_FLOOR_MS = OUTBOUND_ONSET_MS + INBOUND_BACKLOG_MEAN_MS

PIPECAT_VHQ_ONSET_MS = 160.0

_SOXR_NAME = "soxr"
_FALLBACK_NAME = "audioop-ratecv+butterworth"

ACTIVE_RESAMPLER = _FALLBACK_NAME if _SOXR is None else _SOXR_NAME

if _SOXR is None:  # pragma: no cover - the wheel exists on every target platform
    logger.warning(
        "soxr is unavailable (%s) — falling back to audioop.ratecv + a 4th-order "
        "Butterworth low-pass. Out-of-band rejection drops from ~80 dB to ~17 dB, "
        "so the direct/adk lanes will be scored on a WORSE audio path than the "
        "pipecat and livekit lanes, which resample with soxr internally. "
        "Fix the install before trusting a bake-off result.",
        SOXR_IMPORT_ERROR,
    )


_WIDTH_DOWNGRADES: dict[int, int] = {}


def resampler_info() -> dict[str, Any]:
    live = _SOXR is not None
    downgraded = bool(_WIDTH_DOWNGRADES)
    reason = SOXR_IMPORT_ERROR
    if live and downgraded:
        widths = ", ".join(f"width={w} x{n}" for w, n in sorted(_WIDTH_DOWNGRADES.items()))
        reason = f"soxr imported but declined for an unsupported sample width ({widths})"
    return {
        "backend": _SOXR_NAME if live and not downgraded else _FALLBACK_NAME,
        "quality": SOXR_QUALITY if live and not downgraded else "butterworth-order-4",
        "degraded": (not live) or downgraded,
        "reason": reason,
        "width_downgrades": dict(_WIDTH_DOWNGRADES),
    }


def resampler_cost(*, bypassed: bool = False) -> dict[str, Any]:
    if bypassed:
        return {
            "backend": "none",
            "quality": "passthrough",
            "degraded": False,
            "bypassed": True,
            "outbound_onset_ms": 0.0,
            "outbound_backlog_mean_ms": 0.0,
            "inbound_backlog_mean_ms": 0.0,
            "round_trip_floor_ms": 0.0,
            "note": (
                "no resampler on this call: linear PCM16 in host byte order at the "
                "model's own rates in both directions, so audio.py copied bytes and "
                "added nothing. Latency here is the runtime plus the network, with "
                "none of our floor in it — do NOT compare it against a phone-leg "
                "scorecard, which carries ~143 ms that this one does not."
            ),
        }
    info = resampler_info()
    return {
        "backend": info["backend"],
        "quality": info["quality"],
        "degraded": info["degraded"],
        "bypassed": False,
        "outbound_onset_ms": OUTBOUND_ONSET_MS,
        "outbound_backlog_mean_ms": OUTBOUND_BACKLOG_MEAN_MS,
        "inbound_backlog_mean_ms": INBOUND_BACKLOG_MEAN_MS,
        "round_trip_floor_ms": ROUND_TRIP_FLOOR_MS,
        "note": (
            "constants measured on the dev box, not this call. Every responses_ms "
            "entry from a lane that routes through voicelab.audio contains this "
            f"floor. Subtract before comparing against pipecat (soxr VHQ, onset "
            f"{PIPECAT_VHQ_ONSET_MS:.0f} ms) or livekit (resamples internally, "
            "unmeasured)."
        ),
    }


def _use_soxr(width: int) -> bool:
    if _SOXR is None:
        return False
    if width != SAMPLE_WIDTH:
        _WIDTH_DOWNGRADES[width] = _WIDTH_DOWNGRADES.get(width, 0) + 1
        logger.warning(
            "sample width %d is not the PCM16 contract (%d) — this converter runs the "
            "ratecv fallback while soxr is available. /healthz now reports degraded.",
            width,
            SAMPLE_WIDTH,
        )
        return False
    return True


_MAX_DECIMATION = 2.0

_BUTTERWORTH_Q4 = (1 / (2 * math.cos(math.pi / 8)), 1 / (2 * math.cos(3 * math.pi / 8)))

_ANTIALIAS_CUTOFF_RATIO = 0.425

_ENCODING_ALIASES = {
    "mulaw": "mulaw",
    "ulaw": "mulaw",
    "mu-law": "mulaw",
    "u-law": "mulaw",
    "pcmu": "mulaw",
    "audio/x-mulaw": "mulaw",
    "audio/mulaw": "mulaw",
    "audio/pcmu": "mulaw",
    "l16": "l16",
    "pcm": "l16",
    "pcm16": "l16",
    "linear16": "l16",
    "audio/l16": "l16",
    "audio/x-l16": "l16",
    "l16le": "l16le",
    "l16-le": "l16le",
    "pcm16le": "l16le",
    "pcm_s16le": "l16le",
    "audio/l16le": "l16le",
}

LINEAR_ENCODINGS = frozenset({"l16", "l16le"})


def normalize_encoding(name: str) -> str:
    key = (name or "").strip().lower()
    try:
        return _ENCODING_ALIASES[key]
    except KeyError:
        raise ValueError(
            f"unsupported audio encoding {name!r} (expected mulaw, l16 or l16le)"
        ) from None


def linear_needs_swap(encoding: str) -> bool:
    wire_big = L16_BIG_ENDIAN if encoding == "l16" else False
    return wire_big != HOST_BIG_ENDIAN


def ulaw_to_pcm16(data: bytes) -> bytes:
    return audioop.ulaw2lin(data, SAMPLE_WIDTH)


def pcm16_to_ulaw(data: bytes) -> bytes:
    return audioop.lin2ulaw(data, SAMPLE_WIDTH)


def _plan_rates(src_rate: int, dst_rate: int, *, filtered: bool) -> list[int]:
    if src_rate <= 0 or dst_rate <= 0:
        raise ValueError(f"sample rates must be positive, got {src_rate} -> {dst_rate}")
    if src_rate == dst_rate:
        return [src_rate]
    if filtered or src_rate < dst_rate:
        return [src_rate, dst_rate]

    ladder = [dst_rate]
    step = dst_rate
    while src_rate / step > _MAX_DECIMATION:
        step *= 2
        if step >= src_rate:
            break
        ladder.insert(0, step)
    ladder.insert(0, src_rate)
    return ladder


class _Biquad:

    __slots__ = ("a1", "a2", "b0", "b1", "b2", "z1", "z2")

    def __init__(self, cutoff_hz: float, rate: int, q: float) -> None:
        w0 = 2.0 * math.pi * cutoff_hz / rate
        cos_w0 = math.cos(w0)
        alpha = math.sin(w0) / (2.0 * q)
        a0 = 1.0 + alpha
        self.b0 = ((1.0 - cos_w0) / 2.0) / a0
        self.b1 = (1.0 - cos_w0) / a0
        self.b2 = self.b0
        self.a1 = (-2.0 * cos_w0) / a0
        self.a2 = (1.0 - alpha) / a0
        self.z1 = 0.0
        self.z2 = 0.0

    def reset(self) -> None:
        self.z1 = 0.0
        self.z2 = 0.0


class LowPass:

    def __init__(self, cutoff_hz: float, rate: int) -> None:
        self.cutoff_hz = cutoff_hz
        self.rate = rate
        self.sections = [_Biquad(cutoff_hz, rate, q) for q in _BUTTERWORTH_Q4]
        self._tail = b""

    def process(self, pcm: bytes) -> bytes:
        buf = self._tail + pcm if self._tail else pcm
        usable = len(buf) - (len(buf) % SAMPLE_WIDTH)
        self._tail = buf[usable:]
        if not usable:
            return b""
        count = usable // SAMPLE_WIDTH
        samples = struct.unpack(f"<{count}h", buf[:usable])

        one, two = self.sections
        b0a, b1a, b2a, a1a, a2a = one.b0, one.b1, one.b2, one.a1, one.a2
        z1a, z2a = one.z1, one.z2
        b0b, b1b, b2b, a1b, a2b = two.b0, two.b1, two.b2, two.a1, two.a2
        z1b, z2b = two.z1, two.z2

        out: list[int] = []
        append = out.append
        for sample in samples:
            mid = b0a * sample + z1a
            z1a = b1a * sample - a1a * mid + z2a
            z2a = b2a * sample - a2a * mid
            wet = b0b * mid + z1b
            z1b = b1b * mid - a1b * wet + z2b
            z2b = b2b * mid - a2b * wet
            value = int(wet)
            append(32767 if value > 32767 else (-32768 if value < -32768 else value))

        one.z1, one.z2 = z1a, z2a
        two.z1, two.z2 = z1b, z2b
        return struct.pack(f"<{len(out)}h", *out)

    def reset(self) -> None:
        for section in self.sections:
            section.reset()
        self._tail = b""

    def __repr__(self) -> str:
        return f"LowPass({self.cutoff_hz:.0f}Hz@{self.rate})"


class Resampler:

    def __init__(
        self, src_rate: int, dst_rate: int, width: int = SAMPLE_WIDTH, channels: int = CHANNELS
    ) -> None:
        self.src_rate = src_rate
        self.dst_rate = dst_rate
        self.width = width
        self.channels = channels
        self.backend = _SOXR_NAME if _use_soxr(width) else "ratecv"
        self._state: Any = None
        self._stream: Any = None
        self._tail = b""
        if self.backend == _SOXR_NAME and not self.identity:
            self._stream = _SOXR.ResampleStream(
                in_rate=src_rate,
                out_rate=dst_rate,
                num_channels=channels,
                dtype="int16",
                quality=SOXR_QUALITY,
            )

    @property
    def identity(self) -> bool:
        return self.src_rate == self.dst_rate

    def process(self, pcm: bytes) -> bytes:
        if self.identity:
            return pcm
        frame = self.width * self.channels
        buf = self._tail + pcm if self._tail else pcm
        usable = len(buf) - (len(buf) % frame)
        self._tail = buf[usable:]
        if not usable:
            return b""
        if self._stream is not None:
            return self._resample_chunk(buf[:usable], last=False)
        out, self._state = audioop.ratecv(
            buf[:usable], self.width, self.channels, self.src_rate, self.dst_rate, self._state
        )
        return out

    def flush(self) -> bytes:
        self._tail = b""
        if self._stream is None:
            return b""
        out = self._resample_chunk(b"", last=True)
        self._stream.clear()
        return out

    def _resample_chunk(self, pcm: bytes, *, last: bool) -> bytes:
        arr = _NP.frombuffer(pcm, dtype=_NP.int16)
        if self.channels > 1:
            arr = arr.reshape(-1, self.channels)
        out = self._stream.resample_chunk(arr, last=last)
        return _NP.ascontiguousarray(out, dtype=_NP.int16).tobytes()

    def reset(self) -> None:
        self._state = None
        self._tail = b""
        if self._stream is not None:
            self._stream.clear()

    def __repr__(self) -> str:
        return f"Resampler({self.src_rate}->{self.dst_rate}, {self.backend})"


class ResamplerChain:

    def __init__(
        self, src_rate: int, dst_rate: int, width: int = SAMPLE_WIDTH, channels: int = CHANNELS
    ) -> None:
        self.src_rate = src_rate
        self.dst_rate = dst_rate
        self.backend = _SOXR_NAME if _use_soxr(width) else "ratecv"
        filtered = self.backend == _SOXR_NAME
        ladder = _plan_rates(src_rate, dst_rate, filtered=filtered)
        self.stages: list[Resampler] = [
            Resampler(ladder[i], ladder[i + 1], width, channels) for i in range(len(ladder) - 1)
        ]
        if not filtered:
            for stage in self.stages:
                if stage.src_rate / stage.dst_rate > _MAX_DECIMATION:
                    raise RuntimeError(
                        f"law #1: {stage.src_rate}->{stage.dst_rate} decimates steeper than "
                        f"{_MAX_DECIMATION}:1 in one un-filtered ratecv step"
                    )
        self.filters: list[LowPass | None] = [
            LowPass(_ANTIALIAS_CUTOFF_RATIO * stage.dst_rate, stage.src_rate)
            if not filtered and stage.dst_rate < stage.src_rate
            else None
            for stage in self.stages
        ]

    @property
    def rates(self) -> list[int]:
        if not self.stages:
            return [self.src_rate]
        return [self.stages[0].src_rate] + [s.dst_rate for s in self.stages]

    def process(self, pcm: bytes) -> bytes:
        for stage, low_pass in zip(self.stages, self.filters, strict=True):
            if low_pass is not None:
                pcm = low_pass.process(pcm)
            pcm = stage.process(pcm)
        return pcm

    def flush(self) -> bytes:
        carried = b""
        for stage, low_pass in zip(self.stages, self.filters, strict=True):
            if carried:
                if low_pass is not None:
                    carried = low_pass.process(carried)
                carried = stage.process(carried)
            carried += stage.flush()
        return carried

    def reset(self) -> None:
        for stage in self.stages:
            stage.reset()
        for low_pass in self.filters:
            if low_pass is not None:
                low_pass.reset()

    def __repr__(self) -> str:
        return "ResamplerChain(" + "->".join(str(r) for r in self.rates) + f", {self.backend})"


def _is_passthrough(encoding: str, chain: ResamplerChain) -> bool:
    return encoding in LINEAR_ENCODINGS and not linear_needs_swap(encoding) and not chain.stages


def _decode_l16(pcm: bytes, encoding: str = "l16") -> bytes:
    return audioop.byteswap(pcm, SAMPLE_WIDTH) if linear_needs_swap(encoding) else pcm


def _encode_l16(pcm: bytes, encoding: str = "l16") -> bytes:
    return audioop.byteswap(pcm, SAMPLE_WIDTH) if linear_needs_swap(encoding) else pcm


class InboundAudio:

    def __init__(self, src_encoding: str, src_rate: int, dst_rate: int = GEMINI_IN_RATE) -> None:
        self.src_encoding = normalize_encoding(src_encoding)
        self.src_rate = src_rate
        self.dst_rate = dst_rate
        self.chain = ResamplerChain(src_rate, dst_rate)
        self._tail = b""

    @property
    def stages(self) -> list[Resampler]:
        return self.chain.stages

    @property
    def passthrough(self) -> bool:
        return _is_passthrough(self.src_encoding, self.chain)

    def process(self, payload: bytes) -> bytes:
        if self.src_encoding == "mulaw":
            pcm = ulaw_to_pcm16(payload)
        else:
            buf = self._tail + payload if self._tail else payload
            usable = len(buf) - (len(buf) % SAMPLE_WIDTH)
            self._tail = buf[usable:]
            pcm = _decode_l16(buf[:usable], self.src_encoding)
        return self.chain.process(pcm)

    def flush(self) -> bytes:
        self._tail = b""
        return self.chain.flush()

    def reset(self) -> None:
        self._tail = b""
        self.chain.reset()

    def __repr__(self) -> str:
        return f"InboundAudio({self.src_encoding}@{self.src_rate}->pcm16@{self.dst_rate})"


class OutboundAudio:

    def __init__(self, dst_encoding: str, dst_rate: int, src_rate: int = GEMINI_OUT_RATE) -> None:
        self.dst_encoding = normalize_encoding(dst_encoding)
        self.dst_rate = dst_rate
        self.src_rate = src_rate
        self.chain = ResamplerChain(src_rate, dst_rate)
        if src_rate == GEMINI_OUT_RATE and dst_rate == ULAW_RATE:
            expected = (
                [GEMINI_OUT_RATE, ULAW_RATE]
                if self.chain.backend == _SOXR_NAME
                else [GEMINI_OUT_RATE, GEMINI_IN_RATE, ULAW_RATE]
            )
            if self.chain.rates != expected:
                raise RuntimeError(
                    f"law #1: 24k->8k on the {self.chain.backend} backend must go "
                    f"{expected}, got {self.chain.rates}"
                )

    @property
    def stages(self) -> list[Resampler]:
        return self.chain.stages

    @property
    def filters(self) -> list[LowPass | None]:
        return self.chain.filters

    @property
    def passthrough(self) -> bool:
        return _is_passthrough(self.dst_encoding, self.chain)

    def process(self, pcm: bytes) -> bytes:
        out = self.chain.process(pcm)
        if not out:
            return b""
        if self.dst_encoding == "mulaw":
            return pcm16_to_ulaw(out)
        return _encode_l16(out, self.dst_encoding)

    def flush(self) -> bytes:
        out = self.chain.flush()
        if not out:
            return b""
        if self.dst_encoding == "mulaw":
            return pcm16_to_ulaw(out)
        return _encode_l16(out, self.dst_encoding)

    def reset(self) -> None:
        self.chain.reset()

    def __repr__(self) -> str:
        return f"OutboundAudio(pcm16@{self.src_rate}->{self.dst_encoding}@{self.dst_rate})"
