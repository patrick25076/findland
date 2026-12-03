"""Onboarding preview: a website in, the business card out, read-only."""

from datetime import UTC, datetime

import httpx

from findland_mcp.config import Settings
from findland_mcp.contracts import Envelope
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.main import app
from findland_mcp.onboarding import host_of, listing, query_of
from findland_mcp.tools import FindLand

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)


def test_a_site_becomes_a_host_and_search_words() -> None:
    assert host_of("www.Northwind-Huskies.example/safaris") == "northwind-huskies.example"
    assert host_of("javascript:alert(1)") is None
    assert query_of("northwind-huskies.example") == "northwind huskies"


async def test_the_business_on_that_host_is_shown_and_nothing_is_written() -> None:
    fake = FakeUpstream()
    got = await listing(FindLand(fake, clock=lambda: NOW), "https://northwind-huskies.example/")
    assert isinstance(got, Envelope) and got.type == "business" and got.data is not None
    assert got.data["name"] == "Northwind Husky Farm" and got.mode == "fixture"
    assert all(not write for _, _, write in fake.calls)
    assert await listing(FindLand(fake, clock=lambda: NOW), "https://nobody.example") is None


async def test_the_page_draws_the_card() -> None:
    a = app(Settings(public_url="http://localhost:8080", fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        found = (await h.get("/listing", params={"site": "northwind-huskies.example"})).text
        assert "Northwind Husky Farm" in found and "allow-scripts" in found
        missing = (await h.get("/listing", params={"site": "<b>x</b>.example"})).text
        assert "<b>x</b>" not in missing
