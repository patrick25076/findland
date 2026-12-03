"""Finnish public context (aura.py): the register entry and the forecast, fail-soft and never in the way."""

import asyncio
import json
import time
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest

from findland_mcp import aura
from findland_mcp.aura import FakeContext, OpenData, company_fact, weather_fact
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.rank import helsinki_time
from findland_mcp.tools import FindLand, text_answer

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
AT = helsinki_time("2026-12-04T10:00")
READ = "2026-12-03T11:35:00+00:00"


def company(names: list[tuple[str, str]], **more: Any) -> dict[str, Any]:
    return {
        "businessId": {"value": "2261531-3"},
        "names": [{"name": n, "type": t} for n, t in names],
        "registrationDate": "2009-04-20",
        **more,
    }


def test_a_register_entry_matches_its_own_or_a_trade_name_without_the_company_form() -> None:
    own = company_fact("Polar Lapland", "Rovaniemi", {"companies": [company([("Polar Lapland Oy", "1")])]}, READ)
    assert own["value"] == "Registered as Polar Lapland Oy, Business ID 2261531-3, since 20 April 2009"
    assert own["license"] == "CC BY 4.0" and own["source"].endswith("businessId=2261531-3")
    trade = company_fact("Pure Lapland", "Rovaniemi", {"companies": [company([("Husky Travels Oy", "1"), ("Pure Lapland", "3")])]}, READ)
    assert trade["value"].startswith("Registered as Husky Travels Oy (trade name Pure Lapland), Business ID 2261531-3")


def test_no_match_is_said_plainly_and_a_closed_company_says_so() -> None:
    other = company_fact("Huskypoint", "Rovaniemi", {"companies": [company([("Husky Point Holding Oy", "1")])]}, READ)
    assert other["value"] == "No company named Huskypoint in Finland's trade register for Rovaniemi (sole traders are not listed there)"
    bankrupt = company_fact(
        "Pure Lapland", "Rovaniemi", {"companies": [company([("Pure Lapland Oy", "1")], companySituations=[{"type": "KONK"}])]}, READ
    )
    assert bankrupt["value"].endswith(", bankrupt")


def test_the_forecast_is_read_for_the_hour_asked_and_nothing_else() -> None:
    assert AT is not None
    rows = [
        {"time": "2026-12-04T08:00:00Z", "parameter": "Temperature", "value": -5.55},
        {"time": "2026-12-04T08:00:00Z", "parameter": "WeatherSymbol3", "value": 3.0},
        {"time": "2026-12-04T08:00:00Z", "parameter": "WindSpeedMS", "value": 2.1},
    ]
    prov = {"source_url": "https://opendata.fmi.fi/wfs?x=1", "license": "Creative Commons Attribution 4.0", "retrieved_at": READ}
    fact = weather_fact("Rovaniemi", AT, {"rows": rows, "provenance": prov})
    assert fact is not None and fact["value"] == "Forecast for Fri 4 Dec 10:00 in Rovaniemi: -6 °C, cloudy, wind 2 m/s"
    assert fact["license"] == "CC BY 4.0" and fact["via"] == "Aura"
    assert weather_fact("Rovaniemi", AT, {"rows": [{**rows[0], "value": float("nan")}]}) is None
    assert weather_fact("Rovaniemi", AT, {"rows": []}) is None


def scripted(prh: Any, aura_answer: Any, seen: list[httpx.Request]) -> httpx.MockTransport:
    async def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.host == "avoindata.prh.fi":
            result: httpx.Response = await prh(request)
            return result
        call = json.loads(request.content)
        body = {"jsonrpc": "2.0", "id": call["id"], "result": {"structuredContent": aura_answer, "isError": False, "content": []}}
        return httpx.Response(200, text=f"event: message\ndata: {json.dumps(body)}\n\n", headers={"content-type": "text/event-stream"})

    return httpx.MockTransport(handler)


async def test_live_calls_send_only_name_town_and_time_and_are_kept_30_minutes(monkeypatch: pytest.MonkeyPatch) -> None:
    assert AT is not None
    lines: list[dict[str, Any]] = []
    monkeypatch.setattr(aura, "emit", lambda event, attrs=None: lines.append({"event": event, **(attrs or {})}))
    seen: list[httpx.Request] = []

    async def prh(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"companies": [company([("Pure Lapland Oy", "1")])]})

    rows = [{"time": "2026-12-04T08:00:00Z", "parameter": "Temperature", "value": -6.0}]
    clock = [0.0]
    o = OpenData(transport=scripted(prh, {"rows": rows, "provenance": {}}, seen), clock=lambda: clock[0])
    assert (await o.company("Pure Lapland", "Rovaniemi")) is not None
    assert (await o.weather("Rovaniemi", AT)) is not None
    assert (await o.company("pure lapland", "ROVANIEMI")) is not None and len(seen) == 2  # kept
    assert dict(seen[0].url.params) == {"name": "Pure Lapland", "location": "Rovaniemi"}
    sent = json.loads(seen[1].content)["params"]["arguments"]
    assert sent["dataset_id"] == aura.FORECAST and sent["filters"]["place"] == ["Rovaniemi"]
    assert [x["service"] for x in lines] == ["prh", "aura"] and all(isinstance(x["ms"], int) for x in lines)
    clock[0] += 1801
    await o.company("Pure Lapland", "Rovaniemi")
    assert len(seen) == 3  # forgotten after 30 minutes


async def test_slow_or_down_means_no_fact_within_the_cap() -> None:
    async def slow(request: httpx.Request) -> httpx.Response:
        await asyncio.sleep(5)
        return httpx.Response(200, json={})

    o = OpenData(transport=scripted(slow, {}, []), timeout=0.2)
    started = time.monotonic()
    assert await o.company("Pure Lapland", "Rovaniemi") is None
    assert time.monotonic() - started < 1

    async def down(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down")

    assert await OpenData(transport=scripted(down, {}, [])).company("Pure Lapland", "Rovaniemi") is None


async def test_the_per_process_cap_stops_calls() -> None:
    seen: list[httpx.Request] = []

    async def prh(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"companies": []})

    o = OpenData(transport=scripted(prh, {}, seen), clock=lambda: 0.0)
    for i in range(15):
        await o.company(f"Business {i}", "Rovaniemi")
    assert len(seen) == 10  # the burst; the rest wait for the next minute


async def test_the_business_card_shows_the_register_and_forecast_as_sourced_facts() -> None:
    real = {**FakeUpstream().businesses["door-northwind-huskies"], "website": "https://northwind.fi"}  # not sample data
    real["facts"] = [{**f, "source": "https://northwind.fi/"} for f in real["facts"]]
    ctx = FakeContext()
    f = FindLand(FakeUpstream([real]), clock=lambda: NOW, context=ctx)
    env = await f.call("get_business", {"id": "door-northwind-huskies", "when": "2026-12-04T10:00"})
    assert env.ok and env.data is not None
    abouts = {x["about"]: x for x in env.data["facts"]}
    assert abouts["register"]["value"].startswith("Registered as Northwind Husky Farm Oy")
    assert abouts["weather"]["value"].startswith("Forecast for Fri 4 Dec 10:00 in Rovaniemi: -12 °C, clear")
    assert any(n.get("license") == "CC BY 4.0" for n in env.data["notes"])
    prose = "".join(p["text"] for p in env.data["prose"])
    assert "Registered as Northwind Husky Farm Oy" in prose and "Forecast for Fri 4 Dec" in prose
    assert "CC BY 4.0" in text_answer(env)


async def test_slow_public_data_never_holds_the_answer_and_fills_the_cache_later() -> None:
    ctx = FakeContext(delay=0.5)
    f = FindLand(FakeUpstream(), clock=lambda: NOW, context=ctx, context_wait=0.05)
    started = time.monotonic()
    env = await f.call("get_business", {"id": "door-northwind-huskies", "when": "2026-12-04T10:00"})
    assert env.ok and time.monotonic() - started < 0.4
    assert env.data is not None and not [x for x in env.data["facts"] if x["about"] in ("register", "weather")]
    failing = FindLand(FakeUpstream(), clock=lambda: NOW, context=FakeContext(fail=True))
    assert (await failing.call("get_business", {"id": "door-northwind-huskies", "when": "2026-12-04T10:00"})).ok


async def test_sample_businesses_skip_the_register_and_bookings_send_nothing_to_public_data() -> None:
    ctx = FakeContext()
    f = FindLand(FakeUpstream(), clock=lambda: NOW, context=ctx)
    await f.call("get_business", {"id": "door-northwind-huskies", "when": "2026-12-04T10:00"})
    assert [c[0] for c in ctx.calls] == ["weather"]  # a made-up business is never looked up in the register
    ctx.calls.clear()
    await f.call(
        "request_booking",
        {
            "business_id": "door-northwind-huskies",
            "what": "Husky safari",
            "when": "2026-12-04T10:00",
            "party_size": 2,
            "guest_name": "Aino",
        },
    )
    assert ctx.calls == []


async def test_a_search_with_a_town_and_time_reads_the_forecast_alongside() -> None:
    ctx = FakeContext()
    f = FindLand(FakeUpstream(), clock=lambda: NOW, context=ctx)
    await f.call("find_businesses", {"query": "husky safari", "town": "Rovaniemi", "when": "2026-12-04T10:00"})
    await asyncio.sleep(0)
    assert ("weather", "Rovaniemi|2026-12-04T10:00") in ctx.calls


async def test_the_teams_demo_business_is_never_looked_up_in_the_register() -> None:
    demo = {**FakeUpstream().businesses["door-northwind-huskies"], "website": "https://findland.app/demo-business"}
    demo["facts"] = [{**x, "source": "https://findland.app/demo-business"} for x in demo["facts"]]
    ctx = FakeContext()
    await FindLand(FakeUpstream([demo]), clock=lambda: NOW, context=ctx).call("get_business", {"id": "door-northwind-huskies"})
    assert ctx.calls == []
