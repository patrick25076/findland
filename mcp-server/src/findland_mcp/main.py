"""The ASGI app: /mcp (stateless Streamable HTTP, JSON answers), /healthz, /preview, the discovery files and A2A.

Run: `uv run uvicorn --factory findland_mcp.main:app --port 8080`. Hosts the server answers: the one public
address and this machine; any other Host is refused.
"""

import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Final
from urllib.parse import urlsplit

from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.datastructures import MutableHeaders
from starlette.middleware import Middleware
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import BaseRoute, Mount, Route
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from findland_mcp import onboarding, preview
from findland_mcp.a2a import A2A
from findland_mcp.agentui import AgentUI
from findland_mcp.aura import Context, FakeContext, OpenData
from findland_mcp.config import VERSION, Settings, from_env
from findland_mcp.discovery import Discovery
from findland_mcp.feeds import Feeds
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.limits import Limiter
from findland_mcp.log import emit
from findland_mcp.rank import HELSINKI
from findland_mcp.receipts import Receipts, Signer
from findland_mcp.rest import Rest
from findland_mcp.server import build_server
from findland_mcp.tools import FindLand
from findland_mcp.townnow import Digitraffic, FakeLive, FakeSky, Ovation
from findland_mcp.upstream import HttpUpstream, Upstream

LOCAL: Final = ("localhost", "127.0.0.1", "0.0.0.0")  # noqa: S104  Host header names allowed, not a bind
RAILWAY_HEALTH: Final = "healthcheck.railway.app"


def transport_security(public_url: str, extra_hosts: tuple[str, ...] = ()) -> TransportSecuritySettings:
    url = urlsplit(public_url)
    names = [n for n in (url.hostname, *extra_hosts, *LOCAL, RAILWAY_HEALTH) if n]
    hosts = [url.netloc, *(h for n in names for h in ((n,) if ":" in n else (n, f"{n}:*")))]
    origins = [f"{url.scheme}://{url.netloc}", *(f"https://{h}" for h in extra_hosts if ":" not in h)]
    origins += [o for n in LOCAL for o in (f"http://{n}", f"http://{n}:*")]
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
        else HttpUpstream(
            cfg.upstream_url,
            read_timeout=cfg.read_timeout,
            write_timeout=cfg.write_timeout,
            token=cfg.upstream_token,
            proxy_key=cfg.proxy_key,
        )
    )
    receipts = Receipts(Signer(cfg.receipt_key), cfg.public_url, path=cfg.receipts_path)
    limiter = Limiter(per_minute=cfg.tool_rate, burst=max(1.0, cfg.tool_rate / 3), total_per_minute=cfg.tool_total)
    context: Context | None = None
    if cfg.public_data:
        context = FakeContext() if cfg.fixture else OpenData(aura_url=cfg.aura_url, timeout=cfg.public_data_wait)
    live = FakeLive() if cfg.fixture else Digitraffic()
    sky = FakeSky() if cfg.fixture else Ovation()
    feeds = Feeds.fake() if cfg.fixture else Feeds.live(transit_key=cfg.transit_key)
    findland = FindLand(
        up,
        handler_timeout=cfg.handler_timeout,
        receipts=receipts,
        limiter=limiter,
        context=context,
        context_wait=cfg.public_data_wait,
        live=live,
        sky=sky,
        feeds=feeds,
        read_only=cfg.read_only,
    )
    server = build_server(findland)
    mcp_app = server.streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=True,
        json_response=True,
        transport_security=transport_security(cfg.public_url, cfg.extra_hosts),
        host="0.0.0.0",  # noqa: S104  the container's port; Railway's proxy is the only way in
    )
    discovery = Discovery(cfg, extras=findland.extras)
    a2a = A2A(findland, cfg.public_url)
    rest = Rest(findland, cfg.public_url)
    agent_ui = AgentUI(findland, receipts.signer, cfg.public_url)

    async def healthz(request: Request) -> Response:
        return JSONResponse(
            {
                "ok": True,
                "version": VERSION,
                "mode": up.mode,
                "upstream": urlsplit(cfg.upstream_url).netloc,
                "receipt_key": "ephemeral" if receipts.signer.ephemeral else "set",
                "receipts": "file" if receipts.path else "memory",
                "read_only": cfg.read_only,
                "commit": (os.environ.get("RAILWAY_GIT_COMMIT_SHA") or "")[:7] or None,
            }
        )

    built: list[str] = []

    async def preview_page(request: Request) -> Response:
        if not built:  # the samples are fixed (sample businesses, a fixed clock): built once, not per visit
            built.append(await preview.page())
        return HTMLResponse(built[0], headers={"Cache-Control": "no-store"})

    @asynccontextmanager
    async def lifespan(_: Starlette) -> AsyncIterator[None]:
        emit("config.resolved", cfg.public_view())
        warm = asyncio.create_task(feeds.warm(datetime.now(HELSINKI).date()))  # events, sights and parks, read once
        await findland.extras()  # the app's newer tools, so the very first tool list after a deploy names them all
        async with server.session_manager.run():
            yield
        if not warm.done():
            warm.cancel()
        if isinstance(up, HttpUpstream):
            await up.aclose()
        if isinstance(context, OpenData):
            await context.aclose()
        if isinstance(live, Digitraffic):
            await live.aclose()
        if isinstance(sky, Ovation):
            await sky.aclose()
        await feeds.aclose()

    routes: list[BaseRoute] = [
        Route("/healthz", healthz, methods=["GET", "HEAD"]),
        Route("/preview", preview_page, methods=["GET"]),
        *discovery.routes(),
        *a2a.routes(),
        *rest.routes(),
        *agent_ui.routes(),
        *receipts.routes(),
        *onboarding.routes(
            findland,
            Limiter(per_minute=cfg.listing_rate, burst=max(1.0, cfg.listing_rate / 2), total_per_minute=cfg.listing_total),
        ),
        Mount("/", app=mcp_app),
    ]
    return Starlette(routes=routes, lifespan=lifespan, middleware=[Middleware(PageHeaders)])


class PageHeaders:
    """Headers for the pages people open (/preview, /listing, /r): not framed by other sites, no sniffing, no
    referrer. Script rules for the receipt page are set on that page itself."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                if headers.get("content-type", "").startswith("text/html"):
                    for name, value in PAGE_HEADERS.items():
                        headers.setdefault(name, value)
            await send(message)

        await self.app(scope, receive, send_with_headers)


PAGE_HEADERS: Final = {
    "content-security-policy": "frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
}
