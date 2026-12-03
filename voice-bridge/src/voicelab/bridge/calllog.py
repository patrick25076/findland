
from __future__ import annotations

import logging
import threading
from collections import deque
from contextvars import ContextVar

__all__ = ["LIMIT", "bind", "install", "release", "take"]

LIMIT = 600

current_call: ContextVar[str | None] = ContextVar("voicelab_current_call", default=None)
_buffers: dict[str, deque[str]] = {}
_lock = threading.Lock()
_installed = False


class _CallHandler(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        call_id = current_call.get()
        if not call_id:
            return
        try:
            line = self.format(record)
        except Exception:
            return
        with _lock:
            buf = _buffers.get(call_id)
            if buf is not None:
                buf.append(line)


def install() -> None:
    global _installed
    if _installed:
        return
    handler = _CallHandler(level=logging.DEBUG)
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    logging.getLogger().addHandler(handler)
    _installed = True


def bind(call_id: str) -> None:
    install()
    with _lock:
        _buffers[call_id] = deque(maxlen=LIMIT)
    current_call.set(call_id)


def take(call_id: str) -> list[str]:
    with _lock:
        buf = _buffers.get(call_id)
        return list(buf) if buf is not None else []


def release(call_id: str) -> list[str]:
    with _lock:
        buf = _buffers.pop(call_id, None)
    lines = list(buf) if buf is not None else []
    if current_call.get() == call_id:
        current_call.set(None)
    return lines
