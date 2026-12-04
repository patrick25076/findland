"""The whole app in process: /mcp through the SDK's own client, the discovery files, A2A, health, preview."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import httpx
import httpx2
from mcp.client.client import Client
from mcp.client.streamable_http import streamable_http_client
from starlette.applications import Starlette

from findland_mcp.config import Settings
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.main import app

BASE = "http://localhost:8080"


def service() -> Starlette:
    return app(Settings(public_url=BASE, fixture=True, read_only=False), upstream=FakeUpstream())


@asynccontextmanager
async def mcp() -> AsyncIterator[Any]:
    a = service()
    async with a.router.lifespan_context(a), httpx2.AsyncClient(transport=httpx2.ASGITransport(app=a), base_url=BASE) as h:
        async with Client(streamable_http_client(f"{BASE}/mcp", http_client=h)) as c:
            yield c


async def test_tools_cards_and_a_call_over_streamable_http() -> None:
    async with mcp() as c:
        tools = (await c.list_tools()).tools
        assert [t.name for t in tools] == [
            "find_businesses",
            "get_business",
            "request_booking",
            "get_booking",
            "answer_offer",
            "cancel_booking",
            "aurora_outlook",
            "find_outdoor_places",
            "plan_weekend",
            "local_tips",
            "local_conditions",
            "get_there",
            "town_now",
            "compare_offers",
            "ask_business",
            "check_availability",
            "get_availability",
            "price_outlook",
            "whats_on",
            "sights_near",
            "nature_near",
            "bus_route",
            "coach_route",
            "ice_near",
            "ski_areas",
            "town_busy",
            "local_events",  # the app's newer read-only tool, offered as it is
            "book_for_me",  # the app's newer write, offered with its own hints
            "findland_pass",  # read-only: checks a pass code, or says what the pass is
        ]
        resources = (await c.list_resources()).resources
        assert {str(r.uri) for r in resources} == {
            f"ui://findland/{k}-v19.html"
            for k in (
                "comparison",
                "business",
                "booking",
                "aurora",
                "places",
                "now",
                "trip",
                "plan",
                "tips",
                "weather",
                "run",
                "pick",
                "spot",
                "slots",
                "price",
                "table",
                "answer",
                "board",
            )
        }
        read = await c.read_resource("ui://findland/comparison-v19.html")
        assert read.contents[0].mime_type == "text/html;profile=mcp-app"
        old = await c.read_resource("ui://findland/comparison-v1.html")  # a host that kept v1 gets today's card
        assert old.contents[0].text == read.contents[0].text
        got = await c.call_tool("find_businesses", {"query": "leaking pipe", "town": "Helsinki"})
        assert got.structured_content is not None and got.structured_content["type"] == "comparison"
        assert got.content[0].text.startswith("Found") and "Mode:" not in got.content[0].text
        assert got.structured_content["mode"] == "fixture"


async def _get(path: str, **kw: Any) -> httpx.Response:
    a = service()
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url=BASE) as h:
        return await h.request(kw.pop("method", "GET"), path, **kw)


async def test_health_and_discovery_files() -> None:
    assert (await _get("/healthz")).json()["ok"] is True
    card = await _get("/mcp/server-card")
    assert card.headers["content-type"].startswith("application/mcp-server-card+json")
    assert card.json()["remotes"][0]["url"] == f"{BASE}/mcp"
    assert (await _get("/.well-known/ai-catalog.json")).json()["entries"][0]["url"].endswith("/mcp/server-card")
    llms = (await _get("/llms.txt")).text
    assert llms.startswith("# FindLand") and "find_businesses" in llms
    assert (await _get("/.well-known/agent-card.json")).json()["supportedInterfaces"][0]["url"] == f"{BASE}/a2a"


async def test_a2a_answers_a_search_with_a_direct_message_and_writes_nothing() -> None:
    body = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "SendMessage",
        "params": {"message": {"messageId": "m", "role": "ROLE_USER", "parts": [{"text": "husky safari"}]}},
    }
    r = (await _get("/a2a", method="POST", json=body, headers={"a2a-version": "1.0"})).json()
    parts = r["result"]["message"]["parts"]
    assert parts[0]["text"].startswith("Found") and parts[1]["data"]["type"] == "comparison"
    book = {**body, "params": {"message": {"messageId": "m", "role": "ROLE_USER", "parts": [{"data": {"skill": "request_booking"}}]}}}
    assert "error" in (await _get("/a2a", method="POST", json=book, headers={"a2a-version": "1.0"})).json()
    assert (await _get("/a2a", method="POST", json=body)).json()["error"]["code"] == -32009


async def test_the_preview_plays_the_host_for_every_kind() -> None:
    page = (await _get("/preview")).text
    assert 'sandbox", "allow-scripts"' in page
    for kind in ("comparison", "business", "booking"):
        assert f'\\"kind\\":\\"{kind}\\"' in page or f'"kind":"{kind}"' in page or kind in page


async def test_an_unknown_host_is_refused() -> None:
    a = service()
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://evil.example") as h:
        r = await h.post(
            "/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, headers={"accept": "application/json, text/event-stream"}
        )
        assert r.status_code == 421


async def test_the_icon_is_the_site_icon() -> None:
    import httpx

    from findland_mcp.config import Settings
    from findland_mcp.fixtures import FakeUpstream

    a = app(Settings(fixture=True, read_only=False), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        r = await h.get("/favicon.ico")
    assert r.status_code == 308 and r.headers["location"] == "https://findland.app/favicon.ico"


async def test_by_default_nothing_that_books_is_listed_over_http() -> None:
    a = app(Settings(public_url=BASE, fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx2.AsyncClient(transport=httpx2.ASGITransport(app=a), base_url=BASE) as h:
        async with Client(streamable_http_client(f"{BASE}/mcp", http_client=h)) as c:
            names = {t.name for t in (await c.list_tools()).tools}
        health = (await h.get("/healthz")).json()
    assert health["read_only"] is True
    assert "find_businesses" in names and not names & {"request_booking", "answer_offer", "cancel_booking", "book_for_me"}
