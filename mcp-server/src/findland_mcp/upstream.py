"""Our MCP client for the FindLand app's MCP (Patrick's, on Vercel): one JSON-RPC `tools/call` per request.

That server is stateless Streamable HTTP (mcp-handler): it answers a `tools/call` without a session, as
`application/json` or as one SSE `message` event. So this client sends one POST per call and reads either.

Failure rules (kit rules 4 and 13):
- A read is retried once, on a transport error only (connection refused or reset, a broken stream), never after
  a timeout and never on an HTTP status or a JSON-RPC error.
- Each try is cut to what is left of the tool call's deadline (`DEADLINE`); a write is not started with less
  than `MIN_WRITE` seconds left, so the host never cuts one off half way.
- A write is never retried. If the connection was never made, nothing was sent (`unavailable`). Any later
  failure means the owner may have the request (`unknown`): never shown as success, never resent blind.
- After three failures in a row the circuit opens for 30 s and calls answer `unavailable` at once.
"""

import asyncio
import hashlib
import itertools
import json
import secrets
import time
from collections.abc import Mapping
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any, Final, Literal, Protocol

import httpx

from findland_mcp.log import emit
from findland_mcp.resilience import CircuitBreaker

MAX_BODY: Final = 2_000_000
PROTOCOL: Final = "2025-06-18"
CONNECT: Final = 3.0  # seconds to open a connection; a longer wait will not succeed inside a host's deadline
MIN_READ: Final = 2.0
MIN_WRITE: Final = 8.0  # a write is only started with this much of the tool call's time left

# When the current tool call must be done by (time.monotonic()), set once per call in FindLand.call. Each try is
# cut to what is left, so a write is never started too late and then cut off half way by the host.
DEADLINE: ContextVar[float | None] = ContextVar("deadline", default=None)
# Reads that search live (flights, operators' calendars) and need more than the usual read time on a first ask.
SLOW: Final = {"plan_weekend": 25.0, "get_there": 20.0, "recommend": 25.0}
# The assistant the person uses, as one word, passed on so the app's usage counts can tell ChatGPT and Claude apart.
ASSISTANT: ContextVar[str | None] = ContextVar("assistant", default=None)
# A one-way mark of the person calling (sec1), so the app gives each person their own limits and can count
# people. Only from an id that is one person (ChatGPT's openai/subject): ChatGPT and Claude call from their own
# servers, so an address is many people, and marking it would put all of them under one person's limits.
CALLER: ContextVar[str | None] = ContextVar("caller", default=None)


def caller_mark(person: str | None, client: str | None) -> str | None:
    if not person:
        return None
    return hashlib.sha256(f"findland|{person}|{client or ''}".encode()).hexdigest()[:32]


def assistant_of(user_agent: str | None) -> str | None:
    """ChatGPT or Claude from a client's User-Agent, else nothing."""
    a = (user_agent or "").lower()
    if "openai" in a or "chatgpt" in a:
        return "ChatGPT"
    if "claude" in a or "anthropic" in a:
        return "Claude"
    return None


@dataclass(frozen=True)
class Reply:
    """What the tool answered. `data` is its structuredContent (or its text parsed as JSON)."""

    data: dict[str, Any]
    is_error: bool
    text: str


@dataclass(frozen=True)
class Failed:
    """No usable answer. `unavailable`: nothing was changed. `unknown`: a write may have gone through.
    `rejected`: the service answered with a JSON-RPC error (a bad argument, an unknown tool)."""

    kind: Literal["unavailable", "unknown", "rejected"]
    detail: str


Outcome = Reply | Failed


class Upstream(Protocol):
    """The FindLand app's five tools, by their names there."""

    @property
    def mode(self) -> Literal["live", "fixture"]: ...

    async def call(self, tool: str, args: Mapping[str, Any], *, write: bool) -> Outcome: ...


class HttpUpstream:
    def __init__(
        self,
        url: str,
        *,
        read_timeout: float = 10.0,
        write_timeout: float = 20.0,
        token: str | None = None,
        proxy_key: str | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
        breaker: CircuitBreaker | None = None,
    ) -> None:
        self.url = url
        self._read, self._write = read_timeout, write_timeout
        headers = {
            "accept": "application/json, text/event-stream",
            "content-type": "application/json",
            "mcp-protocol-version": PROTOCOL,
            "user-agent": "findland-mcp/0.1",
        }
        if token:
            headers["authorization"] = f"Bearer {token}"
        if proxy_key:
            headers["x-findland-proxy-key"] = proxy_key
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self.breaker = breaker or CircuitBreaker()
        self._ids = itertools.count(1)

    @property
    def mode(self) -> Literal["live", "fixture"]:
        return "live"

    async def aclose(self) -> None:
        await self._client.aclose()

    async def call(self, tool: str, args: Mapping[str, Any], *, write: bool) -> Outcome:
        """One call, logged as one line: service, tool, how long, the outcome and how many tries. Never the args."""
        started = time.monotonic()
        outcome: Outcome = Failed("unknown" if write else "unavailable", "cancelled")
        tries = 0
        try:
            outcome, tries = await self._call(tool, args, write=write)
            return outcome
        finally:  # logged even when the tool call is cancelled around it
            said: str = outcome.kind if isinstance(outcome, Failed) else ("tool_error" if outcome.is_error else "ok")
            emit(
                "upstream.call",
                {
                    "service": "findland-app",
                    "tool": tool,
                    "write": write,
                    "ms": round((time.monotonic() - started) * 1000),
                    "outcome": said,
                    "detail": outcome.detail if isinstance(outcome, Failed) else None,
                    "tries": tries,
                },
            )

    async def list_tools(self) -> list[dict[str, Any]] | None:
        """The app's own tool list, for tools this server does not name yet. None when it cannot be read."""
        rpc_id = next(self._ids)
        started, outcome = time.monotonic(), "ok"
        try:
            async with asyncio.timeout(self._read):
                resp = await self._client.post(self.url, json={"jsonrpc": "2.0", "id": rpc_id, "method": "tools/list", "params": {}})
            message = _message(resp.content[:MAX_BODY], resp.headers.get("content-type", ""), rpc_id) if resp.status_code < 400 else None
            tools = (message or {}).get("result", {}).get("tools") if isinstance((message or {}).get("result"), dict) else None
            if not isinstance(tools, list):
                outcome = "unreadable"
                return None
            return [t for t in tools if isinstance(t, dict)]
        except (httpx.HTTPError, TimeoutError) as e:
            outcome = type(e).__name__
            return None
        finally:
            emit(
                "upstream.call",
                {
                    "service": "findland-app",
                    "tool": "tools/list",
                    "write": False,
                    "ms": round((time.monotonic() - started) * 1000),
                    "outcome": outcome,
                },
            )

    def _limit(self, write: bool, tool: str = "") -> float | None:
        """Seconds this try may take: the configured timeout, cut to what is left of the tool call's deadline.
        None when too little is left to start (a write needs `MIN_WRITE`, so it is never cut off by the host)."""
        limit = self._write if write else max(self._read, SLOW.get(tool, 0.0))
        deadline = DEADLINE.get()
        if deadline is None:
            return limit
        left = deadline - time.monotonic()
        if left < (MIN_WRITE if write else MIN_READ):
            return None
        return min(limit, left)

    async def _call(self, tool: str, args: Mapping[str, Any], *, write: bool) -> tuple[Outcome, int]:
        if self._limit(write, tool) is None:
            return Failed("unavailable", "no time left"), 0  # checked before the breaker: no probe is spent
        if not self.breaker.allow():
            return Failed("unavailable", "circuit open"), 0
        attempts = 1 if write else 2
        last: Failed = Failed("unavailable", "not tried")
        for attempt in range(attempts):
            limit = self._limit(write, tool)
            if limit is None:  # no time for a second try
                self.breaker.failure()
                return last, attempt
            rpc_id = next(self._ids)
            body = {"jsonrpc": "2.0", "id": rpc_id, "method": "tools/call", "params": {"name": tool, "arguments": dict(args)}}
            try:
                async with asyncio.timeout(limit):
                    who, mark = ASSISTANT.get(), CALLER.get()
                    per_call = {k: v for k, v in (("x-findland-client", who), ("x-findland-caller", mark)) if v}
                    if not mark:  # rank1: no person id, so a random mark per request lets equal results take turns
                        per_call["x-findland-rotate"] = secrets.token_hex(8)
                    resp = await self._client.post(
                        self.url,
                        json=body,
                        headers=per_call or None,
                        timeout=httpx.Timeout(limit, connect=min(CONNECT, limit)),
                    )
            except (httpx.ConnectError, httpx.ConnectTimeout) as e:  # the request never left: nothing was sent
                self.breaker.failure()
                last = Failed("unavailable", type(e).__name__)
                if write or isinstance(e, httpx.ConnectTimeout):
                    return last, attempt + 1
                continue
            except (httpx.RequestError, TimeoutError) as e:  # it may have arrived (a timeout, a broken stream, a bad body)
                self.breaker.failure()
                if write:
                    return Failed("unknown", type(e).__name__), attempt + 1
                last = Failed("unavailable", type(e).__name__)
                if isinstance(e, httpx.TimeoutException | TimeoutError):
                    return last, attempt + 1  # a full timeout already spent: no second wait inside the host's deadline
                continue
            except BaseException:  # cancelled by the host: the probe, if this was one, is released as a failure
                self.breaker.failure()
                raise
            outcome = self._read_response(resp, rpc_id, write)
            if isinstance(outcome, Failed) and outcome.kind != "rejected":
                self.breaker.failure()
            else:
                self.breaker.success()
            return outcome, attempt + 1
        return last, attempts

    def _read_response(self, resp: httpx.Response, rpc_id: int, write: bool) -> Outcome:
        if resp.status_code >= 500:
            return Failed("unknown" if write else "unavailable", f"HTTP {resp.status_code}")
        if resp.status_code >= 400:
            return Failed("rejected", f"HTTP {resp.status_code}")
        raw = resp.content[:MAX_BODY]
        message = _message(raw, resp.headers.get("content-type", ""), rpc_id)
        if message is None:
            return Failed("unknown" if write else "unavailable", "unreadable answer")
        if "error" in message:
            err = message["error"] if isinstance(message["error"], dict) else {}
            return Failed("rejected", str(err.get("message", "error"))[:200])
        result = message.get("result")
        if not isinstance(result, dict):
            return Failed("unknown" if write else "unavailable", "no result")
        return reply_of(result)


def _message(raw: bytes, content_type: str, rpc_id: int) -> dict[str, Any] | None:
    """The JSON-RPC answer to `rpc_id`, from a JSON body or from an SSE stream's `data:` lines."""
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return None
    candidates: list[Any] = []
    if "text/event-stream" in content_type:
        for line in text.splitlines():
            if line.startswith("data:"):
                try:
                    candidates.append(json.loads(line[5:].strip()))
                except ValueError:
                    continue
    else:
        try:
            candidates.append(json.loads(text))
        except ValueError:
            return None
    for c in candidates:
        if isinstance(c, dict) and c.get("id") == rpc_id and ("result" in c or "error" in c):
            return c
    return None


def reply_of(result: Mapping[str, Any]) -> Reply:
    """A CallToolResult as a Reply: structuredContent when there is one, else its first text parsed as JSON,
    else the text itself as an error message (`Error: ...`, as the FindLand app writes a thrown error)."""
    content = result.get("content")
    text = ""
    if isinstance(content, list) and content and isinstance(content[0], dict):
        text = str(content[0].get("text", ""))
    is_error = bool(result.get("isError"))
    data = result.get("structuredContent")
    if not isinstance(data, dict):
        try:
            parsed = json.loads(text)
            data = parsed if isinstance(parsed, dict) else {}
        except ValueError:
            data = {"error": text.removeprefix("Error:").strip()[:300]} if is_error else {}
    return Reply(data=data, is_error=is_error, text=text[:2000])
