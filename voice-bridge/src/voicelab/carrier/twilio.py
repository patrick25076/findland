
from __future__ import annotations

import base64
from typing import Any, ClassVar

from voicelab.audio import normalize_encoding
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

TWILIO_ENCODING = "mulaw"
TWILIO_RATE = 8000


class TwilioSerializer(CarrierSerializer):

    name: ClassVar[str] = "twilio"

    def __init__(
        self, outbound_encoding: str | None = None, outbound_rate: int | None = None
    ) -> None:
        if (
            outbound_encoding is not None
            and normalize_encoding(outbound_encoding) != TWILIO_ENCODING
        ):
            raise ValueError(
                f"Twilio Media Streams is mu-law only, cannot send {outbound_encoding!r} "
                "(the L16 quality lever is Telnyx-only)"
            )
        if outbound_rate is not None and outbound_rate != TWILIO_RATE:
            raise ValueError(f"Twilio Media Streams is 8 kHz only, got {outbound_rate}")
        self.stream_sid: str | None = None
        self.call_sid: str | None = None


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
            return CallStop()
        if event == "dtmf":
            digit = self._nested(frame, "dtmf", "digit")
            if isinstance(digit, str) and digit:
                return Dtmf(digit=digit)
            return CarrierNoop(kind="unknown:dtmf")
        if event == "mark":
            return CarrierNoop(kind=f"mark:{self._nested(frame, 'mark', 'name') or ''}")
        if event == "connected":
            return CarrierNoop(kind="connected")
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
        sid = start.get("streamSid") or frame.get("streamSid")
        self.stream_sid = str(sid) if sid else None
        if self.stream_sid is None:
            return CarrierNoop(kind="start:no streamSid")

        fmt = start.get("mediaFormat")
        fmt = fmt if isinstance(fmt, dict) else {}
        try:
            encoding = normalize_encoding(str(fmt.get("encoding", TWILIO_ENCODING)))
        except ValueError as exc:
            return CarrierNoop(kind=f"start:{exc}")
        rate = _frames.as_int(fmt.get("sampleRate"), TWILIO_RATE)

        call_sid = start.get("callSid") or self.stream_sid or ""
        self.call_sid = str(call_sid)
        return CallStart(
            call_id=self.call_sid,
            stream_id=self.stream_sid,
            inbound_encoding=encoding,
            inbound_rate=rate,
            outbound_encoding=encoding,
            outbound_rate=rate,
            custom=_frames.as_str_map(start.get("customParameters")),
        )

    @staticmethod
    def _nested(frame: dict[str, Any], outer: str, key: str) -> Any:
        inner = frame.get(outer)
        return inner.get(key) if isinstance(inner, dict) else None


    def _sid(self) -> str:
        if not self.stream_sid:
            raise RuntimeError(
                "twilio: no streamSid yet — an outbound frame was built before the "
                "start frame was parsed. Twilio drops such frames silently."
            )
        return self.stream_sid

    def media(self, payload: bytes) -> str:
        return _frames.json_frame(
            {
                "event": "media",
                "streamSid": self._sid(),
                "media": {"payload": base64.b64encode(payload).decode("ascii")},
            }
        )

    def clear(self) -> str | None:
        return _frames.json_frame({"event": "clear", "streamSid": self._sid()})

    def mark(self, name: str) -> str | None:
        return _frames.json_frame(
            {"event": "mark", "streamSid": self._sid(), "mark": {"name": name}}
        )

    def hangup(self) -> str | None:
        return None

    def __repr__(self) -> str:
        return f"TwilioSerializer(stream_sid={self.stream_sid!r})"
