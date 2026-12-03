
from __future__ import annotations

import base64
import binascii
import json
from typing import Any

_CALLER_TRACKS = frozenset({"inbound", "inbound_track"})


def decode_frame(raw: str | bytes) -> dict[str, Any] | None:
    if isinstance(raw, bytes | bytearray):
        try:
            raw = raw.decode("utf-8")
        except UnicodeDecodeError:
            return None
    try:
        obj = json.loads(raw)
    except (ValueError, TypeError):
        return None
    return obj if isinstance(obj, dict) else None


def decode_payload(value: Any) -> bytes | None:
    if not isinstance(value, str):
        return None
    try:
        return base64.b64decode(value)
    except (binascii.Error, ValueError):
        return None


def is_caller_track(track: Any) -> bool:
    if track is None:
        return True
    return isinstance(track, str) and track.strip().lower() in _CALLER_TRACKS


def as_int(value: Any, default: int) -> int:
    if isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value
    if isinstance(value, float | str):
        try:
            return int(float(value))
        except (TypeError, ValueError):
            return default
    return default


def as_str_map(value: Any) -> dict[str, str]:
    if not isinstance(value, dict):
        return {}
    return {str(k): "" if v is None else str(v) for k, v in value.items()}


def json_frame(obj: dict[str, Any]) -> str:
    return json.dumps(obj, separators=(",", ":"))
