"""Snow depth and magnetic activity near Rovaniemi from FMI's open data: shaped from recorded answers, fail-soft live."""

import asyncio
import gzip
import time
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest

from findland_mcp import fmi
from findland_mcp.fmi import FMI_SOURCE, FakeGround, FmiGround, level, magnetic_view, rows, snow_view

NOW = datetime(2026, 12, 4, 11, 48, 30, tzinfo=UTC)
RANUA, PELLO = "65.89567 26.40917", "66.90420 24.07980"

# FMI's simple-feature answer, recorded 4 Dec 2026 around 11:48 UTC (header trimmed of its schemaLocation).
HEAD = """<?xml version="1.0" encoding="UTF-8"?>
<wfs:FeatureCollection timeStamp="2026-12-04T11:48:08Z" numberReturned="4" numberMatched="4"
    xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:BsWfs="http://xml.fmi.fi/schema/wfs/2.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
"""


def member(pos: str, when: str, name: str, value: str) -> str:
    return f"""
	<wfs:member>
            <BsWfs:BsWfsElement gml:id="BsWfsElement.1.1.1">
                <BsWfs:Location>
                    <gml:Point gml:id="BsWfsElementP.1.1.1" srsDimension="2" srsName="http://www.opengis.net/def/crs/EPSG/0/4258">
                        <gml:pos>{pos} </gml:pos>
                    </gml:Point>
                </BsWfs:Location>
                <BsWfs:Time>{when}</BsWfs:Time>
                <BsWfs:ParameterName>{name}</BsWfs:ParameterName>
                <BsWfs:ParameterValue>{value}</BsWfs:ParameterValue>
            </BsWfs:BsWfsElement>
	</wfs:member>"""


def doc(*members: str) -> str:
    return HEAD + "".join(members) + "\n</wfs:FeatureCollection>\n"


# fmi::observations::weather::simple, fmisid=137190 and 101933, parameters=snow_aws (the last two of 18 steps each).
SNOW_XML = doc(
    member("66.57944 26.01094", "2026-12-04T11:30:00Z", "snow_aws", "16.0"),
    member("66.57944 26.01094", "2026-12-04T11:40:00Z", "snow_aws", "16.0"),
    member("66.57276 25.84848", "2026-12-04T11:30:00Z", "snow_aws", "18.0"),
    member("66.57276 25.84848", "2026-12-04T11:40:00Z", "snow_aws", "18.0"),
)

# fmi::observations::magnetometer::simple, MAGNX_PT1M_AVG, timestep=1, 09:48 to 11:48 UTC: Ranua and Pello.
RANUA_X = """-82.2 -79.4 -77.4 -79.1 -79.4 -82.8 -83.0 -78.4 -78.8 -79.1 -74.4 -81.8 -86.3 -87.2 -89.9 -90.2 -85.9 -84.0 -82.8 -77.9
-77.0 -77.9 -74.6 -78.0 -78.9 -75.0 -78.1 -85.9 -90.4 -89.9 -90.7 -89.0 -90.1 -92.8 -90.2 -86.7 -84.0 -84.3 -85.5 -85.4 -85.4 -87.1
-89.7 -87.7 -83.8 -81.9 -82.3 -84.8 -86.9 -90.0 -90.3 -87.8 -86.8 -79.6 -75.1 -74.2 -77.5 -82.4 -80.3 -73.6 -74.4 -80.6 -91.5 -88.9
-83.4 -85.9 -84.9 -81.1 -81.4 -86.1 -85.9 -88.3 -91.3 -89.3 -86.0 -83.0 -82.5 -84.6 -85.7 -87.2 -88.8 -91.7 -94.1 -93.4 -91.9 -90.9
-91.4 -89.7 -87.9 -85.8 -85.9 -86.9 -89.5 -88.1 -84.1 -85.6 -88.4 -87.9 -84.6 -83.9 -86.9 -86.8 -84.8 -85.0 -86.0 -86.3 -86.9 -86.4
-86.6 -87.1 -87.5 -87.1 -84.2 -82.8 -82.1 -80.6 -79.8 -81.2 NaN NaN NaN""".split()
PELLO_X = """-622.9 -617.1 -614.0 -617.1 -618.2 -624.6 -626.4 -618.5 -617.8 -618.6 -611.6 -621.9 -629.1 -630.7 -635.3 -635.3 -626.8
-624.1 -624.1 -615.9 -614.6 -617.5 -613.1 -617.8 -619.0 -612.2 -615.9 -627.5 -633.9 -631.1 -632.1 -630.1 -631.9 -636.2 -632.6 -626.8
-623.7 -625.1 -626.6 -626.5 -626.9 -629.6 -632.5 -629.2 -623.7 -621.4 -622.1 -625.3 -628.6 -633.4 -633.7 -628.7 -627.1 -617.3 -612.0
-611.6 -615.7 -622.1 -619.0 -609.0 -610.2 -619.1 -635.2 -630.9 -621.2 -625.3 -625.2 -619.7 -619.8 -627.9 -627.3 -630.1 -635.1 -632.4
-626.8 -622.5 -622.3 -626.1 -627.2 -628.7 -630.8 -635.0 -638.1 -637.0 -635.1 -633.8 -634.4 -632.6 -630.4 -627.2 -627.8 -629.9 -633.5
-630.9 -625.0 -627.9 -632.6 -631.0 -626.4 -625.8 -630.4 -629.8 -627.0 -627.3 -628.7 -629.5 -630.4 -629.2 -629.5 -630.8 -631.0 -630.7
-626.7 -625.5 -623.9 -622.1 -620.8 -622.9 NaN NaN NaN""".split()
START = datetime(2026, 12, 4, 9, 48, tzinfo=UTC)


def station(pos: str, values: list[str], upto: datetime | None = None) -> list[str]:
    stamps = [START + timedelta(minutes=i) for i in range(len(values))]
    return [member(pos, fmi.iso(t), "MAGNX_PT1M_AVG", v) for t, v in zip(stamps, values, strict=True) if upto is None or t <= upto]


MAG_XML = doc(*station(RANUA, RANUA_X), *station(PELLO, PELLO_X))
RANUA_SERIES = [-77.4, -78.4, -86.3, -84.0, -74.6, -85.9, -90.1, -84.3, -89.7, -84.8, -86.8, -82.4]
RANUA_SERIES += [-91.5, -81.1, -91.3, -84.6, -94.1, -89.7, -89.5, -87.9, -84.8, -86.4, -84.2, -81.2]


def test_snow_is_the_airports_newest_depth() -> None:
    assert snow_view(SNOW_XML) == {"cm": 18, "station": "Rovaniemi airport", "at": "2026-12-04T11:40:00Z"}


def test_snow_falls_back_to_apukka_and_refuses_junk() -> None:
    silent_airport = doc(
        member("66.57276 25.84848", "2026-12-04T11:40:00Z", "snow_aws", "NaN"),
        member("66.57944 26.01094", "2026-12-04T11:40:00Z", "snow_aws", "16.0"),
    )
    assert snow_view(silent_airport) == {"cm": 16, "station": "Rovaniemi Apukka", "at": "2026-12-04T11:40:00Z"}
    assert snow_view(doc(member("66.57276 25.84848", "2026-12-04T11:40:00Z", "snow_aws", "-1.0")))["cm"] == 0  # type: ignore[index]
    assert snow_view(doc(member("66.57276 25.84848", "2026-12-04T11:40:00Z", "snow_aws", "9999.0"))) is None
    assert snow_view(doc(member("60.0 25.0", "2026-12-04T11:40:00Z", "snow_aws", "30.0"))) is None  # not one of ours
    assert snow_view(doc()) is None and snow_view(None) is None and snow_view("<html>busy</html") is None
    entity = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><x>&a;</x>'
    assert rows(entity) == [] and rows(SNOW_XML.replace("<wfs:member>", "<!DOCTYPE x><wfs:member>", 1)) == []


def test_only_plain_numbers_utc_times_and_real_positions_are_read() -> None:
    junk = doc(
        member(RANUA, "2026-12-04T11:40:00Z", "MAGNX_PT1M_AVG", "1e999"),
        member(RANUA, "2026-12-04T11:40:00Z", "MAGNX_PT1M_AVG", "inf"),
        member(RANUA, "yesterday", "MAGNX_PT1M_AVG", "1.0"),
        member("abc def", "2026-12-04T11:40:00Z", "MAGNX_PT1M_AVG", "1.0"),
        member("95.0 26.0", "2026-12-04T11:40:00Z", "MAGNX_PT1M_AVG", "1.0"),
        member(RANUA, "2026-12-04T11:40:00Z", "DROP TABLE", "1.0"),
        member(RANUA, "2026-12-04T11:41:00Z", "MAGNX_PT1M_AVG", "-81.2"),
    )
    assert rows(junk) == [(65.89567, 26.40917, datetime(2026, 12, 4, 11, 41, tzinfo=UTC), "MAGNX_PT1M_AVG", -81.2)]


def test_the_nearest_magnetometer_gives_the_hours_range_and_a_two_hour_sparkline() -> None:
    m = magnetic_view(MAG_XML, NOW)
    assert m == {"station": "Ranua", "km": 74, "change": 20.5, "level": "quiet", "at": "2026-12-04T11:45:00Z", "series": RANUA_SERIES}


def test_a_silent_station_hands_over_to_the_next_nearest() -> None:
    quiet_ranua = doc(*station(RANUA, RANUA_X, upto=datetime(2026, 12, 4, 11, 0, tzinfo=UTC)), *station(PELLO, PELLO_X))
    m = magnetic_view(quiet_ranua, NOW)
    assert m is not None and m["station"] == "Pello" and m["km"] == 85 and m["change"] == 29.1 and len(m["series"]) == 24
    stranger = doc(*(member("66.50 25.73", fmi.iso(NOW - timedelta(minutes=i)), "MAGNX_PT1M_AVG", f"{i * 50}.0") for i in range(30)))
    assert magnetic_view(stranger, NOW) is None  # a position we do not know is never read as a station
    assert magnetic_view(MAG_XML, NOW + timedelta(hours=1)) is None  # everything is stale
    assert magnetic_view(doc(*station(RANUA, RANUA_X[:5])), START + timedelta(minutes=5)) is None  # too few points


def test_the_level_follows_the_hours_range() -> None:
    assert [level(v) for v in (0.0, 49.9, 50.0, 150.0, 150.1, 900.0)] == ["quiet", "quiet", "active", "active", "strong", "strong"]
    storm = [f"{-80 - 3 * (i % 60)}.0" for i in range(121)]
    m = magnetic_view(doc(*station(RANUA, storm)), START + timedelta(minutes=121))
    assert m is not None and m["change"] == 177.0 and m["level"] == "strong"


async def test_live_asks_both_queries_at_once_and_keeps_the_answer_five_minutes(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[httpx.Request] = []
    logged: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(fmi, "emit", lambda event, attrs: logged.append((event, attrs)))

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.params["storedquery_id"] == "fmi::observations::magnetometer::simple":
            return httpx.Response(200, content=gzip.compress(MAG_XML.encode()), headers={"content-encoding": "gzip"})
        return httpx.Response(200, text=SNOW_XML)

    ground = FmiGround(transport=httpx.MockTransport(handler), clock=lambda: NOW)
    d = await ground.now()
    assert d == {
        "snow": {"cm": 18, "station": "Rovaniemi airport", "at": "2026-12-04T11:40:00Z"},
        "magnetic": {"station": "Ranua", "km": 74, "change": 20.5, "level": "quiet", "at": "2026-12-04T11:45:00Z", "series": RANUA_SERIES},
        "source": FMI_SOURCE,
    }
    snow = next(r for r in seen if "weather" in r.url.params["storedquery_id"])
    assert snow.url.host == "opendata.fmi.fi" and snow.url.params.get_list("fmisid") == ["137190", "101933"]
    assert snow.url.params["parameters"] == "snow_aws" and snow.url.params["starttime"] == "2026-12-04T08:48:00Z"
    magnet = next(r for r in seen if "magnetometer" in r.url.params["storedquery_id"])
    assert magnet.url.params["timestep"] == "1" and magnet.url.params["starttime"] == "2026-12-04T09:48:00Z"
    assert await ground.now() is d and len(seen) == 2  # kept
    assert sorted((e, a["service"], a["tool"], a["outcome"]) for e, a in logged) == [
        ("live.call", "fmi", "magnetometer", "ok"),
        ("live.call", "fmi", "snow", "ok"),
    ]
    await ground.aclose()


async def test_one_feed_down_leaves_the_other_and_both_down_is_none(monkeypatch: pytest.MonkeyPatch) -> None:
    def magnet_down(request: httpx.Request) -> httpx.Response:
        if "magnetometer" in request.url.params["storedquery_id"]:
            raise httpx.ConnectTimeout("slow", request=request)
        return httpx.Response(200, text=SNOW_XML)

    ground = FmiGround(transport=httpx.MockTransport(magnet_down), clock=lambda: NOW)
    d = await ground.now()
    assert d is not None and d["magnetic"] is None and d["snow"]["cm"] == 18
    await ground.aclose()

    calls = 0

    async def all_down(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if "magnetometer" in request.url.params["storedquery_id"]:
            await asyncio.sleep(1)  # past the timeout
        return httpx.Response(503)

    ground = FmiGround(transport=httpx.MockTransport(all_down), clock=lambda: NOW, timeout=0.05)
    assert await ground.now() is None and await ground.now() is None and calls == 4  # nothing is kept
    await ground.aclose()

    monkeypatch.setattr(fmi, "MAX_BODY", 1000)
    ground = FmiGround(transport=httpx.MockTransport(lambda r: httpx.Response(200, text=MAG_XML)), clock=lambda: NOW)
    assert await ground.now() is None  # too big to read
    await ground.aclose()


async def test_the_fake_has_the_shape_of_the_live_answer() -> None:
    d = await FakeGround().now()
    assert d is not None and d["source"] == FMI_SOURCE and set(d) == {"snow", "magnetic", "source"}
    assert d["snow"] == {"cm": 18, "station": "Rovaniemi airport", "at": "2026-12-04T11:40:00Z"}
    assert d["magnetic"] == magnetic_view(MAG_XML, NOW)


# fmi::observations::weather::simple for fmisid=101990 (Kittilä Pakatti, Levi): 17 cm at 14:30 UTC as read live on
# 4 Dec 2026. One station's answer: its position is not read.
LEVI_XML = doc(
    member("67.66592 24.90972", "2026-12-04T14:20:00Z", "snow_aws", "17.0"),
    member("67.66592 24.90972", "2026-12-04T14:30:00Z", "snow_aws", "17.0"),
)


async def test_any_towns_station_gives_its_snow_kept_five_minutes_and_none_without_a_sensor() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.params["fmisid"] == "101990":
            return httpx.Response(200, text=LEVI_XML)
        return httpx.Response(200, text=doc(member("68.61 27.41", "2026-12-04T14:30:00Z", "snow_aws", "NaN")))  # no sensor

    ground = FmiGround(transport=httpx.MockTransport(handler), clock=lambda: NOW)
    levi = await ground.snow("101990", "Kittilä Pakatti")
    assert levi == {"cm": 17, "station": "Kittilä Pakatti", "at": "2026-12-04T14:30:00Z"}
    assert seen[0].url.params.get_list("fmisid") == ["101990"] and seen[0].url.params["parameters"] == "snow_aws"
    assert seen[0].url.params["storedquery_id"] == "fmi::observations::weather::simple"
    assert await ground.snow("101990", "Kittilä Pakatti") is levi and len(seen) == 1  # kept per station
    assert await ground.snow("102033", "Ivalo airport") is None and await ground.snow("102033", "Ivalo airport") is None
    assert len(seen) == 3  # a None is not kept
    assert await ground.snow("1; DROP", "x") is None and len(seen) == 3  # not an fmisid: nothing is sent
    await ground.aclose()


async def test_past_the_budget_no_fmi_request_is_sent(monkeypatch: pytest.MonkeyPatch) -> None:
    from collections import deque

    monkeypatch.setattr(fmi, "_SENT", deque())
    assert all(fmi.spend(100.0 + i * 0.1) for i in range(fmi.BUDGET)) and not fmi.spend(160.0)
    assert fmi.spend(100.0 + fmi.BUDGET_SECONDS)  # the first one is 5 minutes old: room for one more
    monkeypatch.setattr(fmi, "_SENT", deque([time.monotonic()] * fmi.BUDGET))
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, text=SNOW_XML)

    ground = FmiGround(transport=httpx.MockTransport(handler), clock=lambda: NOW)
    assert await ground.snow("137190", "Rovaniemi airport") is None and await ground.now() is None and seen == []
    await ground.aclose()
