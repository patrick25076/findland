"""The read tools as plain HTTP, for agents and GPT Actions that do not speak MCP: `GET /openapi.json` describes
them (OpenAPI 3.1, built from the same argument models the MCP tools use) and `GET /v1/{tool}?arg=value` runs one.
Same limits, same answers (the envelope), same logging as an MCP call. Writes (booking, cancelling, answering an
offer) stay on MCP, where the assistant shows the person what is being asked first.
"""

from typing import Any, Final

from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from findland_mcp.config import VERSION
from findland_mcp.discovery import CORS, _json, answer
from findland_mcp.limits import client_ip
from findland_mcp.server import OUTPUT_SCHEMA, inline
from findland_mcp.tools import TOOLS, UNTRUSTED, FindLand

STATUS: Final = {"INPUT_INVALID": 422, "RATE_LIMITED": 429, "UPSTREAM_UNAVAILABLE": 503}


def read_tools() -> list[str]:
    return [name for name, t in TOOLS.items() if t.kind == "read"]


def openapi(base: str) -> dict[str, Any]:
    paths: dict[str, Any] = {}
    for name in read_tools():
        t = TOOLS[name]
        schema = inline(t.args.model_json_schema())
        need = set(schema.get("required", []))
        params = []
        for key, prop in (schema.get("properties") or {}).items():
            plain = {k: v for k, v in prop.items() if k not in ("title", "description", "default")}
            if plain.get("type") == "array":
                plain = {"type": "string", "description": "Comma separated."}
            params.append(
                {"name": key, "in": "query", "required": key in need, "description": prop.get("description", ""), "schema": plain}
            )
        paths[f"/v1/{name}"] = {
            "get": {
                "operationId": name,
                "summary": t.title,
                "description": t.description,
                "parameters": params,
                "responses": {
                    "200": {
                        "description": "The answer: a sentence (say), the data and its sources.",
                        "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Envelope"}}},
                    },
                    "422": {"description": "A wrong argument: refusal.next_step says what to send."},
                    "429": {"description": "Too many calls: wait refusal.next_step.hint."},
                },
            }
        }
    return {
        "openapi": "3.1.0",
        "info": {
            "title": "FindLand",
            "version": VERSION,
            "description": f"A travel agent for Rovaniemi, Finland, as plain HTTP. {UNTRUSTED}",
        },
        "servers": [{"url": base}],
        "paths": paths,
        "components": {"schemas": {"Envelope": OUTPUT_SCHEMA}},
    }


def query_args(name: str, request: Request) -> dict[str, Any]:
    """The query string as the tool's arguments: numbers as numbers, lists from commas. The model checks the rest."""
    props = TOOLS[name].args.model_json_schema().get("properties") or {}
    out: dict[str, Any] = {}
    for key, raw in request.query_params.items():
        kind = str(
            (props.get(key) or {}).get("type")
            or next((x.get("type") for x in (props.get(key) or {}).get("anyOf", []) if x.get("type") != "null"), "string")
        )
        if kind == "integer" and raw.lstrip("-").isdigit():
            out[key] = int(raw)
        elif kind == "boolean":
            out[key] = raw.lower() in ("1", "true", "yes")
        elif kind == "array":
            items = [x.strip() for x in raw.split(",") if x.strip()]
            out[key] = [int(x) if x.isdigit() else x for x in items]
        else:
            out[key] = raw
    return out


class Rest:
    def __init__(self, app: FindLand, base: str) -> None:
        self.app, self.base = app, base.rstrip("/")

    def routes(self) -> list[Route]:
        return [
            Route("/openapi.json", self.spec, methods=["GET", "HEAD", "OPTIONS"]),
            Route("/v1/{tool}", self.run, methods=["GET", "OPTIONS"]),
        ]

    async def spec(self, request: Request) -> Response:
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=CORS)
        return answer(request, _json(openapi(self.base)), "application/json")

    async def run(self, request: Request) -> Response:
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=CORS)
        name = request.path_params["tool"]
        if name not in read_tools():
            return JSONResponse({"error": "Unknown tool. See /openapi.json."}, status_code=404, headers=CORS)
        agent = request.headers.get("user-agent", "")[:80] or None
        env = await self.app.call(
            name,
            query_args(name, request),
            client=agent,
            caller=client_ip(request.headers, request.client.host if request.client else None),
        )
        code = 200 if env.ok else STATUS.get(env.refusal.code if env.refusal else "", 502)
        return JSONResponse(env.model_dump(mode="json"), status_code=code, headers={**CORS, "Cache-Control": "no-store"})
