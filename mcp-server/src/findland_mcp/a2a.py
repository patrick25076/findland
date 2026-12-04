"""A read-only A2A endpoint and the Agent Card that points at it.

One FindLand endpoint. A2A 1.0
(a2a-protocol.org): the card must describe an endpoint that really speaks A2A (§8.3.1), so both are here:

- `POST /a2a`: the JSON-RPC binding. `SendMessage` is answered at once with a direct `message` (§3.1.1), built
  from find_businesses or get_business. No task is ever created: `GetTask` and `CancelTask` answer
  TaskNotFound, `ListTasks` an empty list; streaming and push answer the errors an agent that declares neither
  must give.
- `GET /.well-known/agent-card.json`: the card. One server, so the origin's own card is honest here.

Read-only: nothing can be booked through A2A (bookings need the MCP tools and the user's confirmation). A `data`
part names a skill and its arguments; any text is a search. The caller's text is data: no model reads it.
Tested with our own tests only, not with an outside A2A client.
"""

import json
import uuid
from collections.abc import Mapping
from typing import Any, Final

from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from findland_mcp.agentui import A2UI_EXTENSION, A2UI_MEDIA, a2ui_of, route_text
from findland_mcp.config import VERSION
from findland_mcp.discovery import CORS, answer
from findland_mcp.limits import client_ip
from findland_mcp.tools import TOOLS, FindLand, text_answer

PROTOCOL_VERSION: Final = "1.0"
MAX_BODY: Final = 64 * 1024
MAX_PARTS: Final = 8
MAX_TEXT: Final = 200
ERROR_INFO: Final = "type.googleapis.com/google.rpc.ErrorInfo"
DOMAIN: Final = "a2a-protocol.org"
PARSE_ERROR: Final = -32700
INVALID_REQUEST: Final = -32600
METHOD_NOT_FOUND: Final = -32601
INVALID_PARAMS: Final = -32602
A2A_ERRORS: Final[Mapping[str, tuple[int, str]]] = {
    "TASK_NOT_FOUND": (-32001, "Task not found"),
    "PUSH_NOTIFICATION_NOT_SUPPORTED": (-32003, "Push notifications are not supported"),
    "UNSUPPORTED_OPERATION": (-32004, "This operation is not supported"),
    "CONTENT_TYPE_NOT_SUPPORTED": (-32005, "Only text and data parts are read"),
    "VERSION_NOT_SUPPORTED": (-32009, "Only A2A version 1.0 is supported"),
}
STREAMING: Final = frozenset({"SendStreamingMessage", "SubscribeToTask"})
PUSH: Final = frozenset(
    {
        "CreateTaskPushNotificationConfig",
        "GetTaskPushNotificationConfig",
        "ListTaskPushNotificationConfigs",
        "DeleteTaskPushNotificationConfig",
    }
)
SKILLS: Final = tuple(name for name, t in TOOLS.items() if t.kind == "read")  # every read tool; bookings stay on MCP


class _Error(Exception):
    def __init__(self, code: int, message: str, reason: str | None = None) -> None:
        self.code, self.message, self.reason = code, message, reason


def _a2a(reason: str) -> _Error:
    code, message = A2A_ERRORS[reason]
    return _Error(code, message, reason)


def ask_of(message: Any) -> tuple[str, dict[str, Any]]:
    """Which read a message asks for: a `data` part naming a skill, else its text as a search query."""
    if not isinstance(message, dict) or not isinstance(message.get("messageId"), str):
        raise _Error(INVALID_PARAMS, "message.messageId is required")
    if message.get("role") != "ROLE_USER":
        raise _Error(INVALID_PARAMS, "message.role must be ROLE_USER")
    if message.get("taskId"):
        raise _a2a("TASK_NOT_FOUND")
    parts = message.get("parts")
    if not isinstance(parts, list) or not parts or len(parts) > MAX_PARTS:
        raise _Error(INVALID_PARAMS, "message.parts must hold one to eight parts")
    text = ""
    for part in parts:
        if not isinstance(part, dict):
            raise _Error(INVALID_PARAMS, "each part is an object")
        if isinstance(part.get("data"), dict) and "skill" in part["data"]:
            data = dict(part["data"])
            skill = data.pop("skill")
            if skill not in SKILLS:
                raise _Error(INVALID_PARAMS, "skill must be one of the read tools in the agent card")
            return str(skill), data
        if isinstance(part.get("text"), str):
            text += " " + part["text"]
        elif "data" not in part:
            raise _a2a("CONTENT_TYPE_NOT_SUPPORTED")
    query = " ".join(text.split())[:MAX_TEXT]
    if not query:
        raise _Error(INVALID_PARAMS, "send a text or a data part naming a skill")
    return route_text(query)


async def read_capped(request: Request, limit: int) -> bytes | None:
    """The body, or None once it passes `limit` bytes: a stated length is checked first, then the stream is
    counted as it arrives, so a large body is never held in memory."""
    stated = request.headers.get("content-length", "")
    if stated.isdigit() and int(stated) > limit:
        return None
    raw = bytearray()
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > limit:
            return None
    return bytes(raw)


class A2A:
    def __init__(self, app: FindLand, public_url: str) -> None:
        self.app = app
        self.base = public_url.rstrip("/")

    def routes(self) -> list[Route]:
        return [
            Route("/a2a", self.rpc, methods=["POST"]),
            Route("/.well-known/agent-card.json", self.agent_card, methods=["GET", "HEAD", "OPTIONS"]),
            Route("/.well-known/agent.json", self.agent_card, methods=["GET", "HEAD", "OPTIONS"]),  # the older A2A address
        ]

    def card(self) -> dict[str, Any]:
        modes = ["text/plain", "application/json"]
        return {
            "name": "FindLand",
            "description": "A travel agent for Rovaniemi, Finland: the aurora tonight, a plan for the stay, how to get "
            "there, the weather, what travellers say, and local businesses, each fact with its source. Answers carry "
            f"A2UI surfaces. Read-only; to book, use the MCP server at {self.base}/mcp.",
            "supportedInterfaces": [{"url": f"{self.base}/a2a", "protocolBinding": "JSONRPC", "protocolVersion": PROTOCOL_VERSION}],
            "version": VERSION,
            "capabilities": {
                "streaming": False,
                "pushNotifications": False,
                "extendedAgentCard": False,
                "extensions": [{"uri": A2UI_EXTENSION, "description": "Each answer also comes as A2UI messages.", "required": False}],
            },
            "defaultInputModes": modes,
            "defaultOutputModes": modes,
            "skills": [
                {
                    "id": name,
                    "name": TOOLS[name].title,
                    "description": f'{TOOLS[name].description[:300]} Data part: {{"skill": "{name}", ...arguments}}. Text is routed by plain word rules.',
                    "tags": ["read-only", TOOLS[name].card or "text"],
                }
                for name in SKILLS
            ],
        }

    async def agent_card(self, request: Request) -> Response:
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=CORS)
        return answer(request, json.dumps(self.card(), ensure_ascii=False, separators=(",", ":")).encode(), "application/json")

    async def rpc(self, request: Request) -> Response:
        raw = await read_capped(request, MAX_BODY)
        rpc_id: Any = None
        try:
            if raw is None or not raw:
                raise _Error(PARSE_ERROR, "Invalid JSON payload")
            try:
                call = json.loads(raw)
            except ValueError:
                raise _Error(PARSE_ERROR, "Invalid JSON payload") from None
            if not isinstance(call, dict) or call.get("jsonrpc") != "2.0" or not isinstance(call.get("method"), str):
                raise _Error(INVALID_REQUEST, "Request payload validation error")
            if not isinstance(call.get("id"), str | int) or isinstance(call.get("id"), bool):
                raise _Error(INVALID_REQUEST, "Request payload validation error")
            rpc_id, method = call["id"], call["method"]
            if request.headers.get("a2a-version", "").strip() != PROTOCOL_VERSION:  # §3.6: empty means 0.3
                raise _a2a("VERSION_NOT_SUPPORTED")
            params = call.get("params") or {}
            if not isinstance(params, dict):
                raise _Error(INVALID_PARAMS, "Invalid parameters")
            caller = client_ip(request.headers, request.client.host if request.client else None)
            result = await self._dispatch(method, params, caller)
        except _Error as e:
            error: dict[str, Any] = {"code": e.code, "message": e.message}
            if e.reason:
                error["data"] = [{"@type": ERROR_INFO, "reason": e.reason, "domain": DOMAIN}]
            return JSONResponse({"jsonrpc": "2.0", "id": rpc_id, "error": error})
        return JSONResponse({"jsonrpc": "2.0", "id": rpc_id, "result": result})

    async def _dispatch(self, method: str, params: dict[str, Any], caller: str) -> dict[str, Any]:
        if method == "SendMessage":
            return await self._send(params.get("message"), caller)
        if method in ("GetTask", "CancelTask"):
            if not isinstance(params.get("id"), str):
                raise _Error(INVALID_PARAMS, "id is required")
            raise _a2a("TASK_NOT_FOUND")
        if method == "ListTasks":
            return {"tasks": [], "nextPageToken": "", "pageSize": 50, "totalSize": 0}
        if method in STREAMING or method == "GetExtendedAgentCard":
            raise _a2a("UNSUPPORTED_OPERATION")
        if method in PUSH:
            raise _a2a("PUSH_NOTIFICATION_NOT_SUPPORTED")
        raise _Error(METHOD_NOT_FOUND, "Method not found")

    async def _send(self, message: Any, caller: str) -> dict[str, Any]:
        skill, args = ask_of(message)
        env = await self.app.call(skill, args, client="a2a", caller=caller)
        context = message.get("contextId") if isinstance(message, dict) else None
        return {
            "message": {
                "messageId": str(uuid.uuid4()),
                "contextId": context if isinstance(context, str) and 0 < len(context) <= 200 else str(uuid.uuid4()),
                "role": "ROLE_AGENT",
                "parts": [
                    {"text": text_answer(env)},
                    {"data": {"skill": skill, **env.model_dump(mode="json")}, "mediaType": "application/json"},
                    *({"data": m, "mediaType": A2UI_MEDIA} for m in (a2ui_of(env) if env.ok else [])),
                ],
            }
        }
