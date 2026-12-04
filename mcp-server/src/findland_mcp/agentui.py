"""FindLand's answers for agent front-ends that do not draw MCP Apps cards.

- A2UI (a2ui.org, v0.8): `a2ui_of(env)` turns an answer into declarative UI messages (`surfaceUpdate` with a flat
  list of components, then `beginRendering`): a heading, the first sentence, the key lines, and a button per link.
  The A2A endpoint sends them as data parts; the AG-UI stream sends them as a CUSTOM event named "a2ui".
- AG-UI (docs.ag-ui.com): `POST /ag-ui` takes a RunAgentInput and streams the run as server-sent events:
  RUN_STARTED, the tool call (START, ARGS, END, RESULT), the answer as a text message, the A2UI surface, and
  RUN_FINISHED. FindLand is not a model: the last user message goes to one read tool by plain word rules
  (`route_text`), or `forwardedProps` names the tool and its arguments. Bookings stay on MCP.
- A signed tool list: `GET /.well-known/findland-tools.json` holds a SHA-256 of each tool's name, description and
  input schema, signed with the receipt key (Ed25519, key at /.well-known/findland-receipt-keys.json), so anyone
  can check that the descriptions an assistant reads are the ones we published.
The caller's text is data: no model reads it, and it is never put into a URL.
"""

import base64
import hashlib
import json
import re
import uuid
from collections.abc import AsyncIterator, Mapping
from datetime import UTC, datetime, timedelta
from typing import Any, Final

from starlette.requests import Request
from starlette.responses import JSONResponse, Response, StreamingResponse
from starlette.routing import Route

from findland_mcp.contracts import Envelope
from findland_mcp.discovery import CORS, _json, answer
from findland_mcp.limits import client_ip
from findland_mcp.rank import HELSINKI
from findland_mcp.receipts import KEYS_PATH, Signer
from findland_mcp.tools import TOOLS, FindLand

A2UI_VERSION: Final = "v0.8"
A2UI_EXTENSION: Final = "https://a2ui.org/a2a-extension/a2ui/v0.8"
A2UI_MEDIA: Final = "application/json+a2ui"
MAX_BODY: Final = 16_000
MAX_TEXT: Final = 300
POST_CORS: Final = {**CORS, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Accept"}


# ---------- which read a sentence asks for ----------


def route_text(text: str, now: datetime | None = None) -> tuple[str, dict[str, Any]]:
    """Plain word rules, first match wins; anything else is a search for businesses."""
    t = " ".join(text.split())[:MAX_TEXT]
    low = t.lower()
    day = (now or datetime.now(UTC)).astimezone(HELSINKI).date()
    if re.search(r"aurora|northern light|revontul", low):
        return "aurora_outlook", {}
    if re.search(r"\bplan\b|itinerar|weekend|\bstay\b", low):
        return "plan_weekend", {"arrival": str(day + timedelta(days=1)), "departure": str(day + timedelta(days=2))}
    if m := re.search(r"\bfrom ([A-Za-zÀ-ÿ .'-]{2,40}?)(?: to| on| for|[?.!,]|$)", t):
        if re.search(r"get there|get to|flight|fly|train|travel|come|from", low):
            return "get_there", {"origin": m.group(1).strip()}
    if re.search(r"get there|get to rovaniemi|flight|fly to", low):
        return "get_there", {"origin": "Helsinki"}
    if re.search(r"what'?s on|\bevents?\b|concert|festival|market", low):
        return "whats_on", {}
    if re.search(r"national park|nature reserve|wilderness", low):
        return "nature_near", {}
    if re.search(r"\bsights?\b|museum|landmark|sightseeing", low):
        return "sights_near", {}
    if re.search(r"\bcoach\b|between towns|to levi|to yll[aä]s|to saariselk", low):
        return "coach_route", {"origin": "Rovaniemi", "destination": "Levi"}
    if re.search(r"ice thickness|thick is the ice|lake ice|frozen lake|ice on the", low):
        return "ice_near", {}
    if re.search(r"\bski(ing)?\b|slopes?\b|piste", low):
        return "ski_areas", {}
    if re.search(r"how busy|crowded|quiet(er)? time|occupancy", low):
        return "town_busy", {}
    if re.search(r"\bbus\b", low):
        return "bus_route", {"origin": "centre", "destination": "Santa Claus Village"}
    if re.search(r"road|traffic|warning", low):
        return "town_signals", {}
    if re.search(r"right now|webcam|camera|\blive\b", low):
        return "town_now", {}
    if re.search(r"weather|temperature|forecast|what to wear|how cold", low):
        return "local_conditions", {}
    if re.search(r"travell?ers say|worth|\btips?\b|review", low):
        return "local_tips", {"question": t}
    if re.search(r"\bfree\b|trail|ski track|lean-to|outdoor|what can i do", low):
        return "find_outdoor_places", {"query": t}
    return "find_businesses", {"query": t}


# ---------- A2UI ----------


def https(url: object) -> str | None:
    u = str(url or "")
    return u if u.startswith("https://") and len(u) < 2048 and not re.search(r"[\s\"'<>\\`]", u) else None


def lines_of(env: Envelope) -> tuple[str, list[str], list[tuple[str, str]]]:
    """A heading, up to six short lines and up to three links, by kind of answer."""
    d: Mapping[str, Any] = env.data or {}
    kind, lines, links = env.type, [], []
    heading = {
        "aurora": "Northern lights tonight",
        "places": "Free outdoor places",
        "now": "Rovaniemi right now",
        "trip": "Getting to Rovaniemi",
        "plan": "A plan for the stay",
        "tips": "Travellers say",
        "weather": "Weather and daylight",
        "comparison": "Businesses that fit",
        "business": str(d.get("name") or "A business"),
        "booking": "Your booking",
    }.get(kind, "FindLand")
    if kind == "aurora":
        for n in (d.get("nights") or [])[:3]:
            if isinstance(n, Mapping):
                lines.append(f"{n.get('label') or n.get('night')}: {n.get('chance')}")
    elif kind == "trip":
        for o in ((d.get("flights") or {}).get("options") or [])[:3]:
            out = o.get("out") or {}
            lines.append(
                f"{str(o.get('label', '')).capitalize()}: {out.get('departs', '')[-5:]} to {out.get('arrives', '')[-5:]}, {o.get('priceTotalEur')} euro"
            )
            if url := https(o.get("bookingUrl")):
                links.append((f"Book the {o.get('label')} flight", url))
    elif kind == "plan":
        for day in d.get("days") or []:
            for item in (day.get("lines") or [])[:3]:
                lines.append(f"{day.get('weekday', '')} {item.get('when', '')}: {item.get('what', '')}")
                if (url := https(item.get("bookingUrl"))) and len(links) < 3:
                    links.append((f"Book: {str(item.get('what', ''))[:40]}", url))
    elif kind == "tips":
        lines = [str(x.get("tip")) for x in (d.get("tips") or [])[:4] if isinstance(x, Mapping)]
    elif kind == "weather":
        lines = [
            f"{x.get('weekday')}: {x.get('tempMinC')} to {x.get('tempMaxC')} °C"
            for x in (d.get("days") or [])[:5]
            if isinstance(x, Mapping)
        ]
    elif kind == "now":
        lines = [f"{t.get('train')} from {t.get('from')} at {t.get('expected')}" for t in (d.get("trains") or [])[:3]]
    elif kind == "places":
        lines = [f"{p.get('name')}, {p.get('kmFromCentre')} km" for p in (d.get("places") or [])[:6] if isinstance(p, Mapping)]
    elif kind == "comparison":
        for r in (d.get("results") or [])[:5]:
            lines.append(str(r.get("name")))
            if (url := https((r.get("book_direct") or {}).get("url"))) and len(links) < 3:
                links.append((f"Book {str(r.get('name'))[:40]}", url))
    return heading, [str(x)[:200] for x in lines[:6]], links[:3]


def a2ui_of(env: Envelope, surface: str = "findland") -> list[dict[str, Any]]:
    heading, lines, links = lines_of(env)

    def text(cid: str, value: str, hint: str | None = None) -> dict[str, Any]:
        body: dict[str, Any] = {"text": {"literalString": value}}
        if hint:
            body["usageHint"] = hint
        return {"id": cid, "component": {"Text": body}}

    parts = [text("heading", heading, "h3"), text("say", env.say, "body")]
    parts += [text(f"line-{i}", value, "caption") for i, value in enumerate(lines)]
    for i, (label, url) in enumerate(links):
        parts.append(text(f"link-{i}-label", label))
        parts.append(
            {
                "id": f"link-{i}",
                "component": {
                    "Button": {
                        "child": f"link-{i}-label",
                        "action": {"name": "open_url", "context": [{"key": "url", "value": {"literalString": url}}]},
                    }
                },
            }
        )
    children = [p["id"] for p in parts if not p["id"].endswith("-label")]
    root = {"id": "root", "component": {"Card": {"child": "column"}}}
    column = {"id": "column", "component": {"Column": {"children": {"explicitList": children}}}}
    return [
        {"surfaceUpdate": {"surfaceId": surface, "components": [root, column, *parts]}},
        {"beginRendering": {"surfaceId": surface, "root": "root"}},
    ]


# ---------- AG-UI ----------


def sse(event: dict[str, Any]) -> bytes:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n".encode()


def last_user_text(body: Mapping[str, Any]) -> str:
    for m in reversed(body.get("messages") or []):
        if isinstance(m, Mapping) and m.get("role") == "user":
            c = m.get("content")
            if isinstance(c, str):
                return c
            if isinstance(c, list):
                return " ".join(str(x.get("text", "")) for x in c if isinstance(x, Mapping))
    return ""


class AgentUI:
    def __init__(self, app: FindLand, signer: Signer, public_url: str) -> None:
        self.app, self.signer, self.base = app, signer, public_url.rstrip("/")

    def routes(self) -> list[Route]:
        return [
            Route("/ag-ui", self.run, methods=["POST", "OPTIONS"]),
            Route("/.well-known/findland-tools.json", self.signed_tools, methods=["GET", "HEAD", "OPTIONS"]),
        ]

    # A signed list of what each tool says it does.
    def tool_list(self) -> dict[str, Any]:
        tools = []
        for name, t in sorted(TOOLS.items()):
            canon = json.dumps(
                {"name": name, "description": t.description, "inputSchema": t.args.model_json_schema()},
                sort_keys=True,
                separators=(",", ":"),
            )
            tools.append({"name": name, "sha256": hashlib.sha256(canon.encode()).hexdigest()})
        signed = json.dumps(tools, sort_keys=True, separators=(",", ":")).encode()
        return {
            "server": f"{self.base}/mcp",
            "tools": tools,
            "digest": "sha256 over the canonical JSON (sorted keys, no spaces) of name, description and inputSchema",
            "signature": base64.b64encode(self.signer.sign(signed)).decode(),
            "signed": "Ed25519 over the canonical JSON of the tools list",
            "keyId": self.signer.key_id,
            "keys": f"{self.base}{KEYS_PATH}",
        }

    async def signed_tools(self, request: Request) -> Response:
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=CORS)
        return answer(request, _json(self.tool_list()), "application/json")

    async def run(self, request: Request) -> Response:
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=POST_CORS)
        raw = await request.body()
        try:
            body = json.loads(raw) if len(raw) <= MAX_BODY else None
        except ValueError:
            body = None
        if not isinstance(body, dict):
            return JSONResponse({"error": "Send a RunAgentInput as JSON, at most 16 KB."}, status_code=400, headers=POST_CORS)
        thread = str(body.get("threadId") or uuid.uuid4())[:100]
        run = str(body.get("runId") or uuid.uuid4())[:100]
        given = body.get("forwardedProps")
        props: Mapping[str, Any] = given if isinstance(given, Mapping) else {}
        named = props.get("args")
        tool, args = (
            (str(props["tool"]), dict(named) if isinstance(named, Mapping) else {})
            if props.get("tool")
            else route_text(last_user_text(body))
        )
        if TOOLS.get(tool) is None or TOOLS[tool].kind != "read":
            tool, args = "find_businesses", {"query": last_user_text(body)[:MAX_TEXT] or "Rovaniemi"}
        caller = client_ip(request.headers, request.client.host if request.client else None)

        async def events() -> AsyncIterator[bytes]:
            call, msg = f"call-{uuid.uuid4().hex[:12]}", f"msg-{uuid.uuid4().hex[:12]}"
            yield sse({"type": "RUN_STARTED", "threadId": thread, "runId": run})
            yield sse({"type": "TOOL_CALL_START", "toolCallId": call, "toolCallName": tool, "parentMessageId": msg})
            yield sse({"type": "TOOL_CALL_ARGS", "toolCallId": call, "delta": json.dumps(args, ensure_ascii=False)})
            yield sse({"type": "TOOL_CALL_END", "toolCallId": call})
            env = await self.app.call(tool, args, client="ag-ui", caller=caller)
            yield sse(
                {
                    "type": "TOOL_CALL_RESULT",
                    "messageId": f"tool-{call}",
                    "toolCallId": call,
                    "role": "tool",
                    "content": json.dumps(env.model_dump(mode="json"), ensure_ascii=False),
                }
            )
            yield sse({"type": "TEXT_MESSAGE_START", "messageId": msg, "role": "assistant"})
            yield sse({"type": "TEXT_MESSAGE_CONTENT", "messageId": msg, "delta": env.say})
            yield sse({"type": "TEXT_MESSAGE_END", "messageId": msg})
            if env.ok:
                yield sse({"type": "CUSTOM", "name": "a2ui", "value": a2ui_of(env)})
            yield sse({"type": "RUN_FINISHED", "threadId": thread, "runId": run})

        return StreamingResponse(events(), media_type="text/event-stream", headers={**POST_CORS, "Cache-Control": "no-store"})
