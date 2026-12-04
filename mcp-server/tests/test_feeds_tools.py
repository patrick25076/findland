"""The connector's own open-data tools through the whole call path, on the fakes in feeds.py."""

from datetime import UTC, datetime
from typing import Any

from findland_mcp.contracts import Code, Envelope
from findland_mcp.feeds import Feeds
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import TOOLS, FindLand
from findland_mcp.townnow import FakeLive, FakeSky
from findland_mcp.transit import Digitransit

NOW = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)


def app(feeds: Feeds | None = None) -> FindLand:
    return FindLand(FakeUpstream(), clock=lambda: NOW, live=FakeLive(), sky=FakeSky(), feeds=feeds if feeds is not None else Feeds.fake())


def data(env: Envelope) -> dict[str, Any]:
    assert env.data is not None, env.say
    return env.data


async def test_each_new_tool_answers_on_the_board_card() -> None:
    for name, args in (
        ("whats_on", {"days": 14}),
        ("sights_near", {"near": "Santa Claus Village"}),
        ("nature_near", {}),
        ("bus_route", {"origin": "centre", "destination": "Santa Claus Village", "when": "tomorrow 10:00"}),
    ):
        env = await app().call(name, args)
        assert env.ok, (name, env.say)
        assert env.type == "board" and TOOLS[name].card == "board" and env.mode == "fixture"
        board = data(env)["board"]
        assert board["title"] and board["sources"], name
        assert env.say and "Refused" not in env.say


async def test_a_place_the_tools_do_not_know_is_refused_with_the_choices() -> None:
    env = await app().call("sights_near", {"near": "Tokyo"})
    assert env.refusal is not None and env.refusal.code == Code.INPUT_INVALID and "Santa Claus Village" in env.refusal.next_step.hint


async def test_without_a_key_the_bus_planner_is_off_and_nothing_is_sent() -> None:
    env = await app(Feeds(transit=Digitransit(None))).call("bus_route", {"origin": "centre", "destination": "station"})
    assert env.refusal is not None and env.refusal.code == Code.UPSTREAM_UNAVAILABLE and "taxi" in env.refusal.next_step.hint


async def test_snow_on_the_town_card_and_the_magnetic_field_on_the_aurora_card() -> None:
    now = await app().call("town_now", {})
    assert now.ok and isinstance(data(now).get("snow", {}).get("cm"), int)
    sky = await app().call("aurora_outlook", {})
    magnetic = data(sky)["magnetic"]
    assert sky.ok and magnetic["level"] in ("quiet", "active", "strong") and magnetic["source"]["licence"] == "CC BY 4.0"


async def test_without_feeds_the_old_cards_still_answer() -> None:
    bare = FindLand(FakeUpstream(), clock=lambda: NOW, live=FakeLive(), sky=FakeSky())
    plain = await bare.call("town_now", {})
    assert plain.ok and "snow" not in data(plain)
    off = await bare.call("whats_on", {})
    assert off.refusal is not None and off.refusal.code == Code.UPSTREAM_UNAVAILABLE


async def test_the_airport_is_never_a_walk_to_a_city_bus() -> None:
    env = await app().call("bus_route", {"origin": "airport", "destination": "centre"})
    assert env.ok and "airport bus" in env.say and data(env)["board"]["rows"] == [] and "taxi" in data(env)["board"]["note"]
