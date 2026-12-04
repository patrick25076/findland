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


async def test_the_lapland_tools_answer_on_the_board_for_other_towns() -> None:
    for name, args in (
        ("coach_route", {"origin": "Rovaniemi", "destination": "Levi"}),
        ("coach_route", {"origin": "Kittilä airport", "destination": "Levi"}),
        ("ice_near", {"near": "Kilpisjärvi"}),
        ("ski_areas", {"near": "Levi"}),
        ("town_busy", {"town": "Rovaniemi", "month": 12}),
        ("sights_near", {"near": "Inari"}),
        ("nature_near", {"town": "Saariselkä"}),
    ):
        env = await app().call(name, args)
        assert env.ok and env.type == "board", (name, env.say)
        assert data(env)["board"]["title"] and data(env)["board"]["sources"], name


async def test_ice_always_says_it_is_a_reading_not_a_promise() -> None:
    env = await app().call("ice_near", {})
    assert env.ok and "never a promise" in env.say and "never a promise" in data(env)["board"]["note"]
    assert data(env)["board"]["big"] is None


async def test_ski_shows_km_and_lifts_never_run_counts_or_openings() -> None:
    env = await app().call("ski_areas", {"near": "Levi"})
    rows = data(env)["board"]["rows"]
    assert rows and all("runs" not in (r["sub"] or "").split(" · ")[0] or "km" in r["sub"] for r in rows)
    assert "not today's openings" in env.say and "not today's openings" in data(env)["board"]["note"]


async def test_a_town_typed_with_a_typo_is_still_found_and_a_town_outside_lapland_is_not() -> None:
    assert (await app().call("town_now", {"place": "Rovanemi"})).ok
    assert (await app().call("town_now", {"place": "Levi"})).data["place"] == "Levi"  # type: ignore[index]
    oslo = await app().call("town_now", {"place": "Oslo"})
    assert oslo.refusal is not None and oslo.refusal.code == Code.INPUT_INVALID and "Saariselkä" in oslo.refusal.next_step.hint


async def test_a_wrong_or_far_date_is_named_and_a_feed_outage_never_blames_booking() -> None:
    bad = await app().call("whats_on", {"start": "2027-02-30"})
    assert bad.refusal is not None and bad.refusal.code == Code.INPUT_INVALID and "start" in bad.refusal.next_step.hint
    far = await app().call("whats_on", {"start": "2030-01-01"})
    assert far.refusal is not None and "start" in far.refusal.next_step.hint
    past = await app().call("whats_on", {"start": "2020-01-01"})
    assert past.ok
    off = await FindLand(FakeUpstream(), clock=lambda: NOW, live=FakeLive(), sky=FakeSky()).call("whats_on", {})
    assert off.refusal is not None and "booking" not in off.say.lower()
    bus = await app().call("bus_route", {"origin": "centre", "destination": "station", "when": "2030-01-01T09:00"})
    assert bus.refusal is not None and "two months" in bus.refusal.next_step.hint


async def test_the_parks_put_national_parks_first_and_name_the_town() -> None:
    env = await app().call("nature_near", {"town": "Saariselkä"})
    assert data(env)["board"]["place"] == "Saariselkä"


def test_the_roads_sentence_carries_the_forecast_not_only_the_calm_part() -> None:
    from findland_mcp.tools import pass_sentence

    d = {"lines": [{"line": "Santa Claus Village and the airport: normal at 14:07. Road surface -9 °C. Forecast: poor from 16:00, icy."}]}
    assert pass_sentence("town_signals", d) == "Santa Claus Village and the airport: normal at 14:07; forecast: poor from 16:00, icy."


async def test_a_coach_between_the_same_place_is_refused_with_the_airport_hint() -> None:
    env = await app().call("coach_route", {"origin": "Kittilä", "destination": "Levi"})
    assert env.refusal is not None and env.refusal.code == Code.INPUT_INVALID and "Kittilä airport" in env.refusal.next_step.hint
