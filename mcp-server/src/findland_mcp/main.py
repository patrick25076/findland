"""The ASGI app: /mcp (stateless Streamable HTTP, JSON answers), /healthz, /preview, the discovery files and A2A.

Run: `uv run uvicorn --factory findland_mcp.main:app --port 8080`. Hosts the server answers: the one public
address and this machine; any other Host is refused.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Final
from urllib.parse import urlsplit

from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import BaseRoute, Mount, Route

from findland_mcp import onboarding, preview
from findland_mcp.a2a import A2A
from findland_mcp.config import VERSION, Settings, from_env
from findland_mcp.discovery import Discovery
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.log import emit
from findland_mcp.receipts import Receipts, Signer
from findland_mcp.server import build_server
from findland_mcp.tools import FindLand
from findland_mcp.upstream import HttpUpstream, Upstream

LOCAL: Final = ("localhost", "127.0.0.1", "0.0.0.0")
RAILWAY_HEALTH: Final = "healthcheck.railway.app"


def transport_security(public_url: str) -> TransportSecuritySettings:
    url = urlsplit(public_url)
    names = [n for n in (url.hostname, *LOCAL, RAILWAY_HEALTH) if n]
    hosts = [url.netloc, *(h for n in names for h in (n, f"{n}:*"))]
    origins = [f"{url.scheme}://{url.netloc}", *(o for n in LOCAL for o in (f"http://{n}", f"http://{n}:*"))]
    origins += ["https://claude.ai", "https://chatgpt.com", "https://chat.openai.com"]
    return TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=list(dict.fromkeys(hosts)),
        allowed_origins=list(dict.fromkeys(origins)),
    )


def app(settings: Settings | None = None, upstream: Upstream | None = None) -> Starlette:
    cfg = settings or from_env()
    up: Upstream = upstream or (
        FakeUpstream()
        if cfg.fixture
        else HttpUpstream(cfg.upstream_url, read_timeout=cfg.read_timeout, write_timeout=cfg.write_timeout, token=cfg.upstream_token)
    )
    receipts = Receipts(Signer(cfg.receipt_key), cfg.public_url)
    findland = FindLand(up, handler_timeout=cfg.handler_timeout, receipts=receipts)
    server = build_server(findland)
    mcp_app = server.streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=True,
        json_response=True,
        transport_security=transport_security(cfg.public_url),
        host="0.0.0.0",
    )
    discovery = Discovery(cfg)
    a2a = A2A(findland, cfg.public_url)

    async def healthz(request: Request) -> Response:
        return JSONResponse(
            {
                "ok": True,
                "version": VERSION,
                "mode": up.mode,
                "upstream": urlsplit(cfg.upstream_url).netloc,
                "receipt_key": "ephemeral" if receipts.signer.ephemeral else "set",
            }
        )

    async def preview_page(request: Request) -> Response:
        return HTMLResponse(await preview.page(), headers={"Cache-Control": "no-store"})

    @asynccontextmanager
    async def lifespan(_: Starlette) -> AsyncIterator[None]:
        emit("config.resolved", cfg.public_view())
        async with server.session_manager.run():
            yield
        if isinstance(up, HttpUpstream):
            await up.aclose()

    routes: list[BaseRoute] = [
        Route("/healthz", healthz, methods=["GET", "HEAD"]),
        Route("/preview", preview_page, methods=["GET"]),
        *discovery.routes(),
        *a2a.routes(),
        *receipts.routes(),
        *onboarding.routes(findland),
        Mount("/", app=mcp_app),
    ]
    return Starlette(routes=routes, lifespan=lifespan)
