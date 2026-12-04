"""How busy a Lapland municipality is: Statistics Finland's nights, occupancy and room price, read untrusted, fail-soft."""

import asyncio
import json
import time
from typing import Any

import httpx
import pytest

from findland_mcp import stats
from findland_mcp.limits import Cache
from findland_mcp.stats import (
    AREAS,
    CODES,
    CONTENTS,
    COUNTRY,
    FAKE_NIGHTS,
    FAKE_ROOMS,
    MONTH,
    MUNICIPALITIES,
    NIGHTS,
    NIGHTS_URL,
    OCCUPANCY,
    PRICE,
    REGION,
    ROOMS_URL,
    STATS_SOURCE,
    FakeBusy,
    StatFin,
    code_for,
    month_view,
    nights_view,
    rooms_view,
)

ROVANIEMI, KITTILA, LAPLAND = "4_19_191_698", "4_19_196_261", "4_19_***_***"

# A real answer of table 116n (4 Dec 2026), trimmed: notes, links and contact left out, the rest as sent.
REAL = {
    "version": "2.0",
    "class": "dataset",
    "label": "Monthly nights spent and arrivals by country of residence by Region, Country of residence, Month and Information",
    "source": "Statistics Finland, rudolf. Statistics Finland, accommodation statistics",
    "updated": "2026-11-26T06:00:00Z",
    "role": {"time": ["timeperiod_m"], "geo": ["alue_42_20210101", "valtio_52_20200101"], "metric": ["contentscode"]},
    "id": ["alue_42_20210101", "valtio_52_20200101", "timeperiod_m", "contentscode"],
    "size": [1, 2, 2, 1],
    "dimension": {
        "alue_42_20210101": {"label": "Region", "category": {"index": {"4_19_191_698": 0}, "label": {"4_19_191_698": "....698 Rovaniemi"}}},
        "valtio_52_20200101": {
            "label": "Country of residence",
            "category": {"index": {"SS": 0, "UL": 1}, "label": {"SS": "Total", "UL": "Foreign"}},
        },
        "timeperiod_m": {
            "label": "Month",
            "note": ["* preliminary data"],
            "category": {"index": {"2024M12": 0, "2025M12": 1}, "label": {"2024M12": "2024M12", "2025M12": "2025M12"}},
        },
        "contentscode": {
            "label": "Information",
            "category": {
                "index": {"matk-yot": 0},
                "label": {"matk-yot": "Nights spent"},
                "unit": {"matk-yot": {"base": "number", "decimals": 0}},
            },
        },
    },
    "value": [157293, 166865, 146686, 158368],
}

# Real cells of table 116x for Salla, 2018M04 to 2018M06: the held-back ones are null with status ".".
SALLA_ROOMS = {
    "version": "2.0",
    "class": "dataset",
    "id": ["alue_42_20210101", "timeperiod_m", "contentscode"],
    "size": [1, 3, 2],
    "dimension": {
        "alue_42_20210101": {"category": {"index": {"4_19_194_732": 0}, "label": {"4_19_194_732": "....732 Salla"}}},
        "timeperiod_m": {"category": {"index": {"2018M04": 0, "2018M05": 1, "2018M06": 2}}},
        "contentscode": {"category": {"index": {"matk-hkaste": 0, "hhinta": 1}}},
    },
    "value": [47.1, None, None, None, 19.7, None],
    "status": {"1": ".", "2": ".", "3": ".", "5": "."},
}

PERIODS = [f"{2024 + (10 + i) // 12}M{(10 + i) % 12 + 1:02d}" for i in range(24)]  # 2024M11 to 2026M10


def dataset(dims: list[tuple[str, list[str]]], values: list[Any], status: dict[str, str] | None = None) -> dict[str, Any]:
    """A JSON-stat 2.0 answer shaped like PxWeb's."""
    out: dict[str, Any] = {
        "version": "2.0",
        "class": "dataset",
        "id": [name for name, _ in dims],
        "size": [len(codes) for _, codes in dims],
        "dimension": {name: {"category": {"index": {c: i for i, c in enumerate(codes)}}} for name, codes in dims},
        "value": values,
    }
    if status:
        out["status"] = status
    return out


def nights_sample(*codes: str) -> dict[str, Any]:
    """The real 24 months of nights (all guests, then from abroad) for these areas, as table 116n sends them."""
    values = [FAKE_NIGHTS[c][k][i] for c in codes for k in (0, 1) for i in range(24)]
    return dataset([(REGION, list(codes)), (COUNTRY, ["SS", "UL"]), (MONTH, PERIODS), (CONTENTS, [NIGHTS])], values)


def rooms_sample(*codes: str) -> dict[str, Any]:
    values = [FAKE_ROOMS[c][k][i] for c in codes for i in range(24) for k in (0, 1)]
    return dataset([(REGION, list(codes)), (MONTH, PERIODS), (CONTENTS, [OCCUPANCY, PRICE])], values)


def test_the_view_reads_a_real_answer() -> None:
    nights = nights_view(REAL)
    assert nights == {ROVANIEMI: {(2024, 12): (157293, 146686), (2025, 12): (166865, 158368)}}
    assert month_view(nights, {}, ROVANIEMI, 12) == {
        "municipality": "Rovaniemi",
        "area": "municipality",
        "month": 12,
        "year": 2025,
        "nights": 166865,
        "nightsYearBefore": 157293,
        "foreignShare": 0.949,
        "occupancy": None,
        "price": None,
        "byMonth": [{"year": 2024, "month": 12, "nights": 157293}, {"year": 2025, "month": 12, "nights": 166865}],
        "busiest": 12,
        "source": STATS_SOURCE,
    }
    assert month_view(nights, {}, ROVANIEMI, 7) is None  # no July in the answer
    assert month_view(nights, {}, KITTILA, 12) is None


def test_a_month_against_the_year_before_with_occupancy_price_and_the_last_twelve_months() -> None:
    nights, rooms = nights_view(nights_sample(LAPLAND, ROVANIEMI, KITTILA)), rooms_view(rooms_sample(LAPLAND, ROVANIEMI, KITTILA))
    december = month_view(nights, rooms, ROVANIEMI, 12)
    assert december is not None
    assert (december["year"], december["nights"], december["nightsYearBefore"]) == (2025, 166865, 157293)
    assert (december["foreignShare"], december["occupancy"], december["price"]) == (0.949, 0.919, 483.29)
    assert [(m["year"], m["month"]) for m in december["byMonth"]] == [(2025, 11), (2025, 12)] + [(2026, m) for m in range(1, 11)]
    assert [m["nights"] for m in december["byMonth"]] == FAKE_NIGHTS[ROVANIEMI][0][12:]
    assert december["busiest"] == 12
    march = month_view(nights, rooms, KITTILA, 3)
    assert march is not None and march["municipality"] == "Kittilä"
    assert (march["year"], march["nights"], march["nightsYearBefore"], march["foreignShare"]) == (2026, 71376, 75375, 0.649)
    assert (march["occupancy"], march["price"], march["busiest"]) == (0.76, 260.71, 12)
    november = month_view(nights, rooms, LAPLAND, 11)
    assert november is not None and (november["municipality"], november["area"], november["year"]) == ("Lapland", "region", 2025)
    assert (november["nights"], november["nightsYearBefore"]) == (225205, 225318)


def test_the_order_comes_from_each_dimensions_index_not_from_the_list() -> None:
    shuffled = {
        "id": [MONTH, CONTENTS, COUNTRY, REGION],
        "size": [2, 1, 2, 1],
        "dimension": {
            MONTH: {"category": {"index": ["2024M12", "2025M12"]}},
            CONTENTS: {"category": {"index": [NIGHTS]}},
            COUNTRY: {"category": {"index": {"UL": 1, "SS": 0}}},
            REGION: {"category": {"index": {ROVANIEMI: 0}}},
        },
        "value": [157293, 146686, 166865, 158368],
    }
    assert nights_view(shuffled) == nights_view(REAL)


def test_held_back_values_are_none_never_zero() -> None:
    assert rooms_view(SALLA_ROOMS) == {"4_19_194_732": {(2018, 4): (0.471, None), (2018, 5): (None, None), (2018, 6): (0.197, None)}}
    salla = "4_19_194_732"
    nights = nights_view(
        dataset(
            [(REGION, [salla]), (COUNTRY, ["SS", "UL"]), (MONTH, ["2024M11", "2024M12", "2025M11", "2025M12"]), (CONTENTS, [NIGHTS])],
            [5420, 9010, 6100, None, 114, None, None, None],
            {"3": ".", "5": ".", "6": ".", "7": "."},
        )
    )
    held = month_view(nights, rooms_view(SALLA_ROOMS), salla, 12)
    assert held is not None  # this December is held back: last year's answers, with nothing to compare to
    assert (held["year"], held["nights"], held["nightsYearBefore"], held["foreignShare"]) == (2024, 9010, None, None)
    assert (held["occupancy"], held["price"]) == (None, None)
    assert [m["nights"] for m in held["byMonth"]] == [5420, 9010, 6100] and held["busiest"] == 12
    hidden = month_view(
        nights_view(dataset([(REGION, [salla]), (COUNTRY, ["SS"]), (MONTH, ["2025M12"]), (CONTENTS, [NIGHTS])], [None])), {}, salla, 12
    )
    assert hidden is None


def test_numbers_and_shapes_are_untrusted() -> None:
    odd: list[Any] = [12.5, -3, True, "1000", 1e12, float("nan"), 900, 1000]
    nights = nights_view(dataset([(REGION, [ROVANIEMI]), (COUNTRY, ["SS", "UL"]), (MONTH, PERIODS[:4]), (CONTENTS, [NIGHTS])], odd))
    assert nights == {ROVANIEMI: {(2024, 11): (None, None), (2024, 12): (None, None), (2025, 1): (None, 900), (2025, 2): (None, 1000)}}
    too_many = nights_view(
        dataset([(REGION, [ROVANIEMI]), (COUNTRY, ["SS", "UL"]), (MONTH, ["2025M12"]), (CONTENTS, [NIGHTS])], [100, 250])
    )
    view = month_view(too_many, {}, ROVANIEMI, 12)
    assert view is not None and view["foreignShare"] is None  # more from abroad than in all: not believed
    rooms = rooms_view(
        dataset([(REGION, [ROVANIEMI]), (MONTH, PERIODS[:3]), (CONTENTS, [OCCUPANCY, PRICE])], [140, 0, -1, 99999, "80", 120.456])
    )
    assert rooms == {ROVANIEMI: {(2024, 11): (None, None), (2024, 12): (None, None), (2025, 1): (None, 120.46)}}
    bad_months = nights_view(
        dataset([(REGION, [ROVANIEMI]), (COUNTRY, ["SS"]), (MONTH, ["2025M13", "2025-12"]), (CONTENTS, [NIGHTS])], [1, 2])
    )
    assert bad_months == {}
    good = nights_sample(ROVANIEMI)
    broken: list[Any] = [
        None,
        "<html>",
        [good],
        {**good, "value": good["value"][:-1]},
        {**good, "size": [1, 2, 24, 2]},
        {**good, "id": good["id"][:3]},
        {**good, "id": [*good["id"], "extra"], "size": [*good["size"], 1]},
        {**good, "dimension": {**good["dimension"], MONTH: {"category": {"index": {"2025M12": 3}}}}},
        {**good, "value": {"0": 1}},
    ]
    assert all(nights_view(b) == {} for b in broken)
    assert rooms_view(good) == {}  # the other table's shape


def test_names_any_case_and_the_places_counted_only_inside_a_sub_region() -> None:
    assert len(MUNICIPALITIES) == 22 and "lapland" in MUNICIPALITIES and set(MUNICIPALITIES.values()) == set(CODES) <= set(AREAS)
    assert code_for("Kittilä") == code_for(" KITTILA ") == code_for("kittila") == KITTILA
    assert code_for("Enontekio") == "4_19_196_047" and code_for("Levi") is None and code_for(None) is None and code_for("") is None
    torniolaakso = "4_19_193_***"
    assert code_for("Pello") == code_for("ylitornio") == torniolaakso and code_for("Ranua") == LAPLAND
    nights = nights_view(
        dataset([(REGION, [torniolaakso]), (COUNTRY, ["SS", "UL"]), (MONTH, ["2025M12"]), (CONTENTS, [NIGHTS])], [6876, 6536])
    )
    pello = month_view(nights, {}, torniolaakso, 12)
    assert pello is not None and (pello["municipality"], pello["area"], pello["nights"]) == (
        "Torniolaakso (Pello, Ylitornio)",
        "sub-region",
        6876,
    )


async def test_an_unknown_place_or_month_is_none_without_a_call() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(500)

    live = StatFin(transport=httpx.MockTransport(handler))
    for place, month in (("Helsinki", 12), ("rovaniemi", 13), ("rovaniemi", 0), ("", 5), ("inari", True)):
        assert await live.month(place, month) is None
    assert seen == []
    await live.aclose()


def serve(seen: list[dict[str, Any]], nights: Any = None, rooms: Any = None) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append({"method": request.method, "url": str(request.url), "body": json.loads(request.content)})
        if str(request.url) == NIGHTS_URL:
            return httpx.Response(200, json=nights if nights is not None else nights_sample(LAPLAND, ROVANIEMI, KITTILA))
        return httpx.Response(200, json=rooms if rooms is not None else rooms_sample(LAPLAND, ROVANIEMI, KITTILA))

    return httpx.MockTransport(handler)


async def test_the_live_tables_ask_only_what_is_needed_and_keep_it_a_day(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(stats, "emit", lambda event, attrs=None: calls.append({"event": event, **(attrs or {})}))
    seen: list[dict[str, Any]] = []
    live = StatFin(transport=serve(seen))
    december = await live.month("Rovaniemi", 12)
    assert december is not None and (december["nights"], december["occupancy"], december["price"]) == (166865, 0.919, 483.29)
    assert sorted((s["method"], s["url"]) for s in seen) == [("POST", NIGHTS_URL), ("POST", ROOMS_URL)]
    asked = {s["url"]: {q["code"]: q["selection"] for q in s["body"]["query"]} | {"format": s["body"]["response"]["format"]} for s in seen}
    assert asked[NIGHTS_URL] == {
        REGION: {"filter": "item", "values": CODES},
        COUNTRY: {"filter": "item", "values": ["SS", "UL"]},
        MONTH: {"filter": "top", "values": ["24"]},
        CONTENTS: {"filter": "item", "values": [NIGHTS]},
        "format": "json-stat2",
    }
    assert asked[ROOMS_URL] == {
        REGION: {"filter": "item", "values": CODES},
        MONTH: {"filter": "top", "values": ["24"]},
        CONTENTS: {"filter": "item", "values": [OCCUPANCY, PRICE]},
        "format": "json-stat2",
    }
    assert len(CODES) == 16
    assert sorted((c["event"], c["service"], c["tool"], c["outcome"]) for c in calls) == [
        ("live.call", "statfin", "nights", "ok"),
        ("live.call", "statfin", "rooms", "ok"),
    ]
    march = await live.month("KITTILA", 3)
    assert march is not None and march["nights"] == 71376 and len(seen) == 2  # from the day's answer
    assert await live.month("kolari", 3) is None and len(seen) == 2  # not in this answer: None, and no new ask
    await live.aclose()


async def test_a_failure_is_none_and_not_kept_and_the_last_answer_covers_a_stall(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(stats, "emit", lambda event, attrs=None: calls.append(attrs or {}))
    state = {"nights": "down", "rooms": "down"}

    def handler(request: httpx.Request) -> httpx.Response:
        which = "nights" if str(request.url) == NIGHTS_URL else "rooms"
        if state[which] == "down":
            raise httpx.ConnectTimeout("slow", request=request)
        if state[which] == "busy":
            return httpx.Response(503, text="busy")
        if state[which] == "html":
            return httpx.Response(200, text="<html>maintenance</html>")
        if state[which] == "odd":
            return httpx.Response(200, json={"error": "no such table"})
        sample = nights_sample(ROVANIEMI) if which == "nights" else rooms_sample(ROVANIEMI)
        return httpx.Response(200, json=sample)

    live = StatFin(transport=httpx.MockTransport(handler))
    assert await live.month("rovaniemi", 12) is None
    assert sorted(c["outcome"] for c in calls) == ["ConnectTimeout", "ConnectTimeout"]
    state["nights"] = "up"
    partial = await live.month("rovaniemi", 12)
    assert partial is not None and partial["nights"] == 166865 and (partial["occupancy"], partial["price"]) == (None, None)
    state["rooms"] = "up"
    whole = await live.month("rovaniemi", 12)
    assert whole is not None and whole["occupancy"] == 0.919  # the half answer was not kept: asked again
    assert len(calls) == 6
    live._cache = Cache(seconds=-1, size=2)  # the day is over
    state.update(nights="busy", rooms="html")
    assert await live.month("rovaniemi", 12) == whole  # the site stalls: the last whole answer
    state.update(nights="odd", rooms="odd")
    assert await live.month("rovaniemi", 12) == whole
    assert [c["outcome"] for c in calls[6:8]] in (["HTTP 503", "JSONDecodeError"], ["JSONDecodeError", "HTTP 503"])
    assert [c["outcome"] for c in calls[8:]] == ["unreadable", "unreadable"]
    await live.aclose()


async def test_a_stalled_site_is_cut_at_the_timeouts_and_closing_stops_the_fetch(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(stats, "emit", lambda event, attrs=None: calls.append(attrs or {}))

    async def handler(request: httpx.Request) -> httpx.Response:
        await asyncio.sleep(5)
        return httpx.Response(200, json={})

    live = StatFin(timeout=0.05, fill_timeout=0.2, transport=httpx.MockTransport(handler))
    started = time.monotonic()
    assert await live.month("rovaniemi", 12) is None
    assert time.monotonic() - started < 0.15 and calls == []  # the ask is answered; the fetch goes on
    await asyncio.sleep(0.3)
    assert [c["outcome"] for c in calls] == ["TimeoutError", "TimeoutError"]  # and gives up at fill_timeout
    assert await live.month("rovaniemi", 12) is None
    await live.aclose()
    assert [c["outcome"] for c in calls[2:]] == ["cancelled", "cancelled"]


async def test_a_slow_answer_lands_in_the_background_one_fetch_at_a_time() -> None:
    seen: list[str] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        seen.append(str(request.url))
        await asyncio.sleep(0.2)  # the site loading table 116n, much shortened
        sample = nights_sample(ROVANIEMI) if str(request.url) == NIGHTS_URL else rooms_sample(ROVANIEMI)
        return httpx.Response(200, json=sample)

    live = StatFin(timeout=0.05, fill_timeout=2, transport=httpx.MockTransport(handler))
    first, second = await asyncio.gather(live.month("rovaniemi", 12), live.month("rovaniemi", 3))
    assert first is None and second is None
    assert len(seen) == 2  # two asks, one fetch
    await asyncio.sleep(0.3)
    december = await live.month("rovaniemi", 12)
    assert december is not None and december["nights"] == 166865 and len(seen) == 2  # it landed in the cache
    live._cache = Cache(seconds=-1, size=2)  # the day is over
    started = time.monotonic()
    assert await live.month("rovaniemi", 12) == december  # yesterday's answer at once, while today's loads
    assert time.monotonic() - started < 0.15 and len(seen) == 4
    await live.aclose()


async def test_the_fake_answers_with_the_real_numbers_of_december_2026() -> None:
    fake = FakeBusy()
    december = await fake.month("Rovaniemi", 12)
    assert december is not None and december["source"] == STATS_SOURCE
    assert (december["year"], december["nights"], december["occupancy"], december["price"]) == (2025, 166865, 0.919, 483.29)
    march = await fake.month("kittila", 3)
    assert march is not None and (march["nights"], march["nightsYearBefore"], march["busiest"]) == (71376, 75375, 12)
    july = await fake.month("Ranua", 7)
    assert july is not None and (july["municipality"], july["year"], july["nights"], july["nightsYearBefore"]) == (
        "Lapland",
        2026,
        249837,
        255071,
    )
    assert await fake.month("kolari", 12) is None and await fake.month("nowhere", 1) is None and await fake.month("rovaniemi", 14) is None
