"""One way to log: `emit(event, attrs)`, one JSON line per event.
Never pass a secret, a guest's name or a tool argument's free text."""

import json
import logging
import sys
from collections.abc import Mapping
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

# The tool call a line belongs to, set once per call in FindLand.call, so upstream lines carry it too.
REQUEST_ID: ContextVar[str | None] = ContextVar("request_id", default=None)

_log = logging.getLogger("findland_mcp")
if not _log.handlers:
    _handler = logging.StreamHandler(sys.stdout)
    _handler.setFormatter(logging.Formatter("%(message)s"))
    _log.addHandler(_handler)
    _log.setLevel(logging.INFO)
    _log.propagate = False


def emit(event: str, attrs: Mapping[str, Any] | None = None) -> None:
    line: dict[str, Any] = {"at": datetime.now(UTC).isoformat(timespec="milliseconds"), "event": event}
    rid = REQUEST_ID.get()
    if rid:
        line["request_id"] = rid
    _log.info(json.dumps({**line, **(attrs or {})}, ensure_ascii=False, default=str))
