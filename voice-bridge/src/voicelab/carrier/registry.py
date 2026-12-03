
from __future__ import annotations

from voicelab.carrier.base import CarrierSerializer
from voicelab.carrier.browser import BrowserSerializer
from voicelab.carrier.twilio import TwilioSerializer

SERIALIZERS: dict[str, type[CarrierSerializer]] = {
    TwilioSerializer.name: TwilioSerializer,
    BrowserSerializer.name: BrowserSerializer,
}


def get_serializer(name: str) -> type[CarrierSerializer]:
    key = (name or "").strip().lower()
    try:
        return SERIALIZERS[key]
    except KeyError:
        known = ", ".join(carrier_names())
        raise ValueError(f"unknown carrier {name!r} (known: {known})") from None


def carrier_names() -> list[str]:
    return sorted(SERIALIZERS)
