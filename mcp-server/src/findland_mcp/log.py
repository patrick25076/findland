"""One way to log: `emit(event, attrs)`, one JSON line per event.
Never pass a secret, a guest's name or a tool argument's free text."""

import json
import logging
import sys
from collections.abc import Mapping
from typing import Any

_log = logging.getLogger("findland_mcp")
if not _log.handlers:
    _handler = logging.StreamHandler(sys.stdout)
    _handler.setFormatter(logging.Formatter("%(message)s"))
    _log.addHandler(_handler)
    _log.setLevel(logging.INFO)
    _log.propagate = False


def emit(event: str, attrs: Mapping[str, Any] | None = None) -> None:
    _log.info(json.dumps({"event": event, **(attrs or {})}, ensure_ascii=False, default=str))
