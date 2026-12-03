
from __future__ import annotations

import asyncio
import re
import time
from collections.abc import Awaitable, Callable, Iterable, Iterator, Mapping
from dataclasses import dataclass, field
from typing import Any

__all__ = ["ToolDef", "ToolHandler", "ToolRegistry", "ToolResult", "failed_result", "tool_failed"]

ToolHandler = Callable[[dict[str, Any]], Awaitable[Any]]

_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_-]{0,63}$")

DEFAULT_TIMEOUT_S = 8.0


@dataclass(frozen=True)
class ToolDef:

    name: str
    description: str
    handler: ToolHandler
    parameters: Mapping[str, Any] = field(default_factory=dict)
    timeout_s: float = DEFAULT_TIMEOUT_S
    licenses: tuple[str, ...] = ()
    ends_call: bool = False

    def __post_init__(self) -> None:
        if not _NAME_RE.match(self.name):
            raise ValueError(f"tool name {self.name!r} is not a valid function name")
        if not self.description.strip():
            raise ValueError(f"tool {self.name!r} needs a description; the model reads it")
        if self.timeout_s <= 0:
            raise ValueError(f"tool {self.name!r}: timeout_s must be positive")
        if self.parameters and self.parameters.get("type", "object") != "object":
            raise ValueError(f"tool {self.name!r}: parameters must be an object schema")

    def declaration(self) -> dict[str, Any]:
        decl: dict[str, Any] = {"name": self.name, "description": self.description}
        if self.parameters:
            decl["parameters_json_schema"] = dict(self.parameters)
        return decl


@dataclass(frozen=True)
class ToolResult:

    call_id: str
    name: str
    ok: bool
    result: dict[str, Any]
    elapsed_ms: float
    error: str | None = None


def tool_failed(result: Mapping[str, Any] | None) -> bool:
    if not isinstance(result, Mapping):
        return False
    if not result.get("error"):
        return result.get("ok") is False
    return True


def failed_result(result: Mapping[str, Any], note: str | None) -> dict[str, Any]:
    out = dict(result)
    if note:
        out["atentie"] = note
    return out


class ToolRegistry:

    def __init__(self, tools: Iterable[ToolDef] = ()) -> None:
        self._tools: dict[str, ToolDef] = {}
        for tool in tools:
            if tool.name in self._tools:
                raise ValueError(f"duplicate tool name {tool.name!r}")
            self._tools[tool.name] = tool

    def __len__(self) -> int:
        return len(self._tools)

    def __bool__(self) -> bool:
        return bool(self._tools)

    def __iter__(self) -> Iterator[ToolDef]:
        return iter(self._tools.values())

    def names(self) -> tuple[str, ...]:
        return tuple(self._tools)

    def get(self, name: str) -> ToolDef | None:
        return self._tools.get(name)


    def to_gemini(self) -> list[dict[str, Any]]:
        if not self._tools:
            return []
        return [{"function_declarations": [t.declaration() for t in self._tools.values()]}]


    async def execute(self, call_id: str, name: str, args: Mapping[str, Any]) -> ToolResult:
        started = time.perf_counter()

        def done(ok: bool, result: Mapping[str, Any], error: str | None = None) -> ToolResult:
            return ToolResult(
                call_id=call_id,
                name=name,
                ok=ok,
                result=dict(result),
                elapsed_ms=(time.perf_counter() - started) * 1000.0,
                error=error,
            )

        tool = self._tools.get(name)
        if tool is None:
            msg = f"unknown tool {name!r}"
            return done(False, {"ok": False, "error": msg}, msg)
        try:
            value = await asyncio.wait_for(tool.handler(dict(args)), timeout=tool.timeout_s)
        except TimeoutError:
            msg = f"timeout after {tool.timeout_s:g}s"
            return done(False, {"ok": False, "error": msg}, msg)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            msg = f"{type(exc).__name__}: {exc}"
            return done(False, {"ok": False, "error": msg}, msg)
        if isinstance(value, Mapping):
            return done(True, value)
        return done(True, {"result": value})
