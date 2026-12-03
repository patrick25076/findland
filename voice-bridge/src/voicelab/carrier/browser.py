
from __future__ import annotations

import base64
from typing import Any, ClassVar

from voicelab.audio import (
    GEMINI_IN_RATE,
    GEMINI_OUT_RATE,
    InboundAudio,
    OutboundAudio,
    normalize_encoding,
)
from voicelab.carrier import _frames
from voicelab.carrier.base import (
    CallStart,
    CallStop,
    CarrierEvent,
    CarrierNoop,
    CarrierSerializer,
    Dtmf,
    InboundMedia,
)

BROWSER_ENCODING = "l16le"

BROWSER_IN_RATE = GEMINI_IN_RATE

BROWSER_OUT_RATE = GEMINI_OUT_RATE

BROWSER_BYTE_ORDER = "little"


class BrowserSerializer(CarrierSerializer):

    name: ClassVar[str] = "browser"

    def __init__(
        self, outbound_encoding: str | None = None, outbound_rate: int | None = None
    ) -> None:
        if (
            outbound_encoding is not None
            and normalize_encoding(outbound_encoding) != BROWSER_ENCODING
        ):
            raise ValueError(
                f"the browser leg is host-order PCM16 only, cannot send "
                f"{outbound_encoding!r} — its whole value is that nothing transcodes"
            )
        if outbound_rate is not None and outbound_rate != BROWSER_OUT_RATE:
            raise ValueError(
                f"the browser leg plays at the model's own {BROWSER_OUT_RATE} Hz, "
                f"got {outbound_rate} — anything else puts a resampler in the path"
            )
        self.call_id: str | None = None
        self.inbound_rate: int = BROWSER_IN_RATE


    def parse(self, raw: str | bytes) -> CarrierEvent:
        frame = _frames.decode_frame(raw)
        if frame is None:
            return CarrierNoop(kind="malformed")

        event = frame.get("event")
        if event == "media":
            return self._parse_media(frame)
        if event == "start":
            return self._parse_start(frame)
        if event == "stop":
            return CallStop(reason=self._nested(frame, "stop", "reason"))
        if event == "dtmf":
            digit = self._nested(frame, "dtmf", "digit")
            if isinstance(digit, str) and digit:
                return Dtmf(digit=digit)
            return CarrierNoop(kind="unknown:dtmf")
        if event in ("connected", "ping", "pong"):
            return CarrierNoop(kind=str(event))
        if event == "mark":
            return CarrierNoop(kind=f"mark:{self._nested(frame, 'mark', 'name') or ''}")
        return CarrierNoop(kind=f"unknown:{event}")

    def _parse_media(self, frame: dict[str, Any]) -> CarrierEvent:
        media = frame.get("media")
        if not isinstance(media, dict):
            return CarrierNoop(kind="media:undecodable")
        if not _frames.is_caller_track(media.get("track")):
            return CarrierNoop(kind="media:outbound")
        payload = _frames.decode_payload(media.get("payload"))
        if payload is None:
            return CarrierNoop(kind="media:undecodable")
        return InboundMedia(payload=payload)

    def _parse_start(self, frame: dict[str, Any]) -> CarrierEvent:
        start = frame.get("start")
        start = start if isinstance(start, dict) else {}
        fmt = start.get("media_format")
        fmt = fmt if isinstance(fmt, dict) else {}

        order = str(fmt.get("byte_order", BROWSER_BYTE_ORDER)).strip().lower()
        if order not in (BROWSER_BYTE_ORDER, "le", ""):
            return CarrierNoop(kind=f"start:byte_order {order!r} is not little-endian")

        try:
            declared = normalize_encoding(str(fmt.get("encoding", BROWSER_ENCODING)))
        except ValueError as exc:
            return CarrierNoop(kind=f"start:{exc}")
        if declared == "mulaw":
            return CarrierNoop(
                kind="start:the browser leg does not carry mu-law (it exists to avoid companding)"
            )

        self.inbound_rate = _frames.as_int(fmt.get("sample_rate"), BROWSER_IN_RATE)
        call_id = start.get("call_id") or start.get("callId") or ""
        self.call_id = str(call_id) if call_id else "web"
        return CallStart(
            call_id=self.call_id,
            stream_id=None,
            inbound_encoding=BROWSER_ENCODING,
            inbound_rate=self.inbound_rate,
            outbound_encoding=BROWSER_ENCODING,
            outbound_rate=BROWSER_OUT_RATE,
            custom=_frames.as_str_map(start.get("custom")),
        )

    @staticmethod
    def _nested(frame: dict[str, Any], outer: str, key: str) -> Any:
        inner = frame.get(outer)
        return inner.get(key) if isinstance(inner, dict) else None


    def media(self, payload: bytes) -> str:
        return _frames.json_frame(
            {
                "event": "media",
                "media": {
                    "payload": base64.b64encode(payload).decode("ascii"),
                    "rate": BROWSER_OUT_RATE,
                },
            }
        )

    def clear(self) -> str | None:
        return _frames.json_frame({"event": "clear"})

    def mark(self, name: str) -> str | None:
        return _frames.json_frame({"event": "mark", "mark": {"name": name}})

    def hangup(self) -> str | None:
        return _frames.json_frame({"event": "hangup"})

    def transcript(self, role: str, text: str, final: bool) -> str | None:
        return _frames.json_frame(
            {
                "event": "transcript",
                "transcript": {"role": role, "text": text, "final": final},
            }
        )

    def __repr__(self) -> str:
        return f"BrowserSerializer(call_id={self.call_id!r}, in={self.inbound_rate})"


def audio_path(inbound_rate: int = BROWSER_IN_RATE) -> dict[str, Any]:
    inbound = InboundAudio(BROWSER_ENCODING, inbound_rate, GEMINI_IN_RATE)
    outbound = OutboundAudio(BROWSER_ENCODING, BROWSER_OUT_RATE, GEMINI_OUT_RATE)
    clean = inbound.passthrough and outbound.passthrough
    return {
        "carrier": BrowserSerializer.name,
        "encoding": BROWSER_ENCODING,
        "inbound": f"{inbound_rate} Hz -> {GEMINI_IN_RATE} Hz",
        "outbound": f"{GEMINI_OUT_RATE} Hz -> {BROWSER_OUT_RATE} Hz",
        "inbound_ladder": inbound.chain.rates,
        "outbound_ladder": outbound.chain.rates,
        "passthrough": clean,
        "note": (
            "no resampling, no companding, no byte swap: audio.py copies bytes in "
            "both directions, so this leg measures the runtime and nothing else"
            if clean
            else f"this browser captures at {inbound_rate} Hz, so the bridge is "
            f"resampling to {GEMINI_IN_RATE} Hz. The run still works but it is NOT "
            "the clean path and must not be compared against AI Studio"
        ),
    }
