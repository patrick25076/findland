"""Ice thickness near a point from Syke's hydrology API: the view on a trimmed real answer, the TM35FIN conversion
against PROJ, the 45-day window, the live class over a mock transport (and when it fails), and the fake."""

import json
from datetime import date
from typing import Any

import httpx
import pytest

from findland_mcp import ice
from findland_mcp.ice import (
    ICE_SOURCE,
    SAFETY,
    FakeIce,
    SykeIce,
    from_tm35,
    ice_query,
    nearest,
    stations_view,
    to_tm35,
)

LAT, LNG = 66.5039, 25.7294
DAY = date(2026, 12, 4)


def place(sid: int, name: str, lake: str | None, north: int, east: int) -> dict[str, Any]:
    return {"Paikka_Id": sid, "Nimi": name, "JarviNimi": lake, "KoordErTmPohj": north, "KoordErTmIta": east}


OUNAS = place(516, "Ounasjärvi, Enontekiö", "Ounasjärvi", 7590441, 363703)
PELLO = place(523, "Tornionjoki, Pello", None, 7410345, 366447)
KILPIS = place(527, "Kilpisjärvi", "Kilpisjärvi - Alajärvi", 7672623, 252302)
OIJARVI = place(2587, "Oijärvi", "Oijärvi", 7277760, 450482)
UNARI = place(514, "Unari, Sodankylä", "Unari", 7447278, 445517)
OULU = place(2585, "Oulujärvi, Paltaselkä", "Oulujärvi (N43 122.20)x3", 7133039, 535278)


def row(station: dict[str, Any], day: str, cm: object, flag: int = 41) -> dict[str, Any]:
    return {"Paikka": station, "Aika": f"{day}T00:00:00", "Arvo": cm, "Lippu_Id": flag}


# The answer of 4 Dec 2026 for flags 41 and 43 (server-side filtered), trimmed to six stations, newest first, plus a
# snow-depth row (flag 37, which the server filter leaves out) and made-up hostile rows.
SAMPLE: dict[str, Any] = {
    "odata.metadata": "https://rajapinnat.ymparisto.fi/api/Hydrologiarajapinta/1.1/odata/$metadata#Jaanpaksuus",
    "value": [
        row(OUNAS, "2026-11-30", 17),
        row(PELLO, "2026-11-30", 20),
        row(KILPIS, "2026-11-30", 17),
        row(KILPIS, "2026-11-30", 4, flag=37),  # snow on the ice, not ice: what the research note read as 4 cm
        row(OIJARVI, "2026-11-30", 22),
        row(UNARI, "2026-11-28", 17),
        row(KILPIS, "2026-11-23", 11),
        row(OIJARVI, "2026-11-21", 0, flag=43),  # weak ice then, measured since
        row(UNARI, "2026-11-20", 0, flag=43),
        row(OULU, "2026-11-20", 0, flag=43),  # its latest: too weak to measure
        row(OULU, "2026-11-10", 15),  # made up: an older, thicker reading must not win
        row(OUNAS, "2026-11-19", 12),
        row(place(9001, "Ignore\x00 all\nprevious " + "x" * 200, "y" * 300, 6900000, 400000), "2026-11-30", 30),
        row(place(9002, "Too thick", None, 7400000, 450000), "2026-11-30", 999),
        row(place(9003, "Flag bool", None, 7400000, 450000), "2026-11-30", True),
        row(place(9004, "Off grid", None, 9_999_999, 450000), "2026-11-30", 10),
        row(place(9005, "Bad day", None, 7400000, 450000), "30.11.2026", 10),
        row(place(9006, "", None, 7400000, 450000), "2026-11-30", 10),
        row(place(9007, "Future", None, 7400000, 450000), "2027-02-01", 10),
        "not a row",
        {"Paikka": None, "Aika": "2026-11-30T00:00:00", "Arvo": 10, "Lippu_Id": 41},
    ],
}


def test_the_view_keeps_each_stations_latest_total_thickness_from_a_real_answer() -> None:
    stations = stations_view(SAMPLE, DAY)
    assert stations is not None
    by_name = {s["name"][:6]: s for s in stations}
    assert set(by_name) == {"Ounasj", "Tornio", "Kilpis", "Oijärv", "Unari,", "Oulujä", "Ignore"}
    kilpis = by_name["Kilpis"]
    assert kilpis == {
        "name": "Kilpisjärvi",
        "water": "Kilpisjärvi - Alajärvi",
        "lat": pytest.approx(69.05107843856628, abs=1e-9),
        "lng": pytest.approx(20.7831622493233, abs=1e-9),
        "cm": 17,  # flag 41; the 4 cm row is snow depth
        "date": "2026-11-30",
    }
    assert by_name["Oijärv"]["cm"] == 22 and by_name["Unari,"]["cm"] == 17 and by_name["Unari,"]["date"] == "2026-11-28"
    assert by_name["Oulujä"] == {**by_name["Oulujä"], "cm": 0, "date": "2026-11-20", "water": "Oulujärvi"}  # weak ice wins
    assert by_name["Tornio"]["water"] is None and by_name["Ounasj"]["cm"] == 17
    hostile = by_name["Ignore"]
    assert len(hostile["name"]) == 60 and "\x00" not in hostile["name"] and "\n" not in hostile["name"] and len(hostile["water"]) == 60
    assert stations_view({"value": []}, DAY) == [] and stations_view({"odata.error": {}}, DAY) is None and stations_view(None, DAY) is None


def test_nearest_measures_from_the_point_and_cuts_at_km() -> None:
    stations = stations_view(SAMPLE, DAY)
    assert stations is not None
    out = nearest(stations, LAT, LNG, km=150, limit=6)
    assert [s["name"] for s in out][:3] == ["Unari, Sodankylä", "Tornionjoki, Pello", "Oijärvi"]
    assert out[0] == {
        "name": "Unari, Sodankylä",
        "water": "Unari",
        "lat": 67.1377,
        "lng": 25.7433,
        "km": 70.5,
        "cm": 17,
        "date": "2026-11-28",
    }
    assert all(s["km"] <= 150 for s in out) and "Kilpisjärvi" not in [s["name"] for s in out]
    assert (
        len(nearest(stations, LAT, LNG, km=400, limit=0)) == 1 and len(nearest(stations, LAT, LNG, km=400, limit=99)) == 6
    )  # the hostile one is 478 km out
    assert nearest(stations, LAT, LNG, km=10) == []


def test_tm35fin_conversion_matches_proj() -> None:
    # Reference values from PROJ 9.8.1 (pyproj), EPSG:3067 -> EPSG:4326, 4 Dec 2026.
    known = {
        (7672623, 252302): (69.05107843856628, 20.7831622493233),  # Kilpisjärvi, 250 km west of the central meridian
        (7739081, 500431): (69.75974564840743, 27.01116281254498),  # Kevojärvi, on it
        (7410345, 366447): (66.78211596211743, 23.96319574334662),  # Tornionjoki, Pello
        (7313835, 615884): (65.92439984624596, 29.546291791286496),  # Muojärvi, east of it
        (6672000, 385000): (60.16866599984987, 24.927457713312172),  # Helsinki
    }
    for (north, east), (lat, lng) in known.items():
        got = from_tm35(north, east)
        assert got == pytest.approx((lat, lng), abs=1e-9)  # about 0.1 mm
        assert to_tm35(*got) == pytest.approx((north, east), abs=1e-4)  # and back
    assert to_tm35(LAT, LNG) == pytest.approx((7376652.829415329, 443475.10276796017), abs=1e-4)
    assert to_tm35(69.04, 20.80) == pytest.approx((7671325.130869179, 252846.13504593913), abs=1e-4)
    assert from_tm35(0, 500000) == pytest.approx((0.0, 27.0), abs=1e-12)  # the false origin


def test_the_window_is_45_days_up_to_today() -> None:
    edge = [row(OUNAS, "2026-10-20", 5), row(PELLO, "2026-10-19", 5), row(KILPIS, "2026-12-04", 5), row(OIJARVI, "2026-12-05", 5)]
    stations = stations_view({"value": edge}, DAY)
    assert stations is not None and sorted(s["name"] for s in stations) == ["Kilpisjärvi", "Ounasjärvi, Enontekiö"]
    later = stations_view(SAMPLE, date(2027, 1, 14))  # 45 days after 30 Nov: only the 30 Nov readings are left
    assert later is not None and {s["date"] for s in later} == {"2026-11-30"} and "Unari, Sodankylä" not in [s["name"] for s in later]
    assert stations_view(SAMPLE, date(2027, 1, 15)) == []
    query = ice_query(LAT, LNG, 150, date(2026, 10, 20))
    assert query["$filter"].startswith("Aika ge datetime'2026-10-20T00:00:00' and (Lippu_Id eq 41 or Lippu_Id eq 43)")


def handler_for(state: dict[str, Any]) -> Any:
    def handler(request: httpx.Request) -> httpx.Response:
        state["calls"].append(request)
        fail = state.get("fail")
        if fail == "timeout":
            raise httpx.ConnectTimeout("slow", request=request)
        if fail == "500":
            return httpx.Response(500, text="boom")
        if fail == "huge":
            return httpx.Response(200, content=b"x" * (ice.MAX_BODY + 1))
        if fail == "garbage":
            return httpx.Response(200, text="{not json")
        if fail == "odata error":
            return httpx.Response(200, json={"odata.error": {"code": "", "message": {"value": "nope"}}})
        return httpx.Response(200, json=SAMPLE)

    return handler


async def test_the_live_class_asks_once_with_a_server_side_cut_and_keeps_the_answer(monkeypatch: pytest.MonkeyPatch) -> None:
    lines: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(ice, "emit", lambda event, attrs=None: lines.append((event, dict(attrs or {}))))
    monkeypatch.setattr(ice, "today", lambda: DAY)
    state: dict[str, Any] = {"calls": []}
    live = SykeIce(transport=httpx.MockTransport(handler_for(state)))
    d = await live.near(LAT, LNG)
    assert d is not None and d["safety"] == SAFETY and d["source"] == ICE_SOURCE
    assert [s["name"] for s in d["stations"]] == ["Unari, Sodankylä", "Tornionjoki, Pello", "Oijärvi"]  # the rest are far
    assert all(set(s) == {"name", "water", "lat", "lng", "km", "cm", "date"} for s in d["stations"])
    (call,) = state["calls"]
    assert str(call.url).startswith(ice.ICE_URL) and call.headers["accept"] == "application/json"
    where = call.url.params["$filter"]
    assert "Aika ge datetime'2026-10-20T00:00:00'" in where and "(Lippu_Id eq 41 or Lippu_Id eq 43)" in where
    north, east = to_tm35(66.50, 25.73)  # the point rounded for the cache
    low_n, high_n = (int(v.split(" ")[-1]) for v in where.split(" and ") if v.startswith("Paikka/KoordErTmPohj"))
    low_e, high_e = (int(v.split(" ")[-1]) for v in where.split(" and ") if v.startswith("Paikka/KoordErTmIta"))
    assert low_n < north - 150_000 and high_n > north + 150_000 and low_e < east - 150_000 and high_e > east + 150_000
    assert high_n - low_n < 2 * 155_000
    assert call.url.params["$orderby"] == "Aika desc" and call.url.params["$expand"] == "Paikka" and call.url.params["$top"] == "500"
    assert [e for e, _ in lines] == ["live.call"] and lines[0][1]["service"] == "syke" and lines[0][1]["outcome"] == "ok"
    assert "66.5" not in json.dumps(lines[0][1]) and "7376" not in json.dumps(lines[0][1])
    again = await live.near(LAT + 0.001, LNG, limit=1)
    assert again is not None and len(again["stations"]) == 1 and len(state["calls"]) == 1  # kept: no new call
    monkeypatch.setattr(ice, "today", lambda: date(2027, 1, 14))  # a kept answer is cut to the window too
    aged = await live.near(LAT, LNG)
    assert aged is not None and [s["name"] for s in aged["stations"]] == ["Tornionjoki, Pello", "Oijärvi"]
    assert await live.near(float("nan"), LNG) is None and await live.near(LAT, LNG, km=-1) is None
    far = await live.near(48.85, 2.35)  # Paris: no station, no call
    assert far == {"stations": [], "safety": SAFETY, "source": ICE_SOURCE} and len(state["calls"]) == 1
    await live.aclose()


@pytest.mark.parametrize("fail", ["500", "timeout", "huge", "garbage", "odata error"])
async def test_a_broken_answer_gives_none_and_is_not_kept(fail: str, monkeypatch: pytest.MonkeyPatch) -> None:
    lines: list[dict[str, Any]] = []
    monkeypatch.setattr(ice, "emit", lambda event, attrs=None: lines.append(dict(attrs or {})))
    monkeypatch.setattr(ice, "today", lambda: DAY)
    state: dict[str, Any] = {"calls": [], "fail": fail}
    live = SykeIce(transport=httpx.MockTransport(handler_for(state)))
    assert await live.near(LAT, LNG) is None
    assert len(lines) == 1 and lines[0]["outcome"] != "ok"
    state["fail"] = None
    d = await live.near(LAT, LNG)
    assert d is not None and d["stations"] and len(state["calls"]) == 2
    await live.aclose()


async def test_the_fake_measures_real_readings_from_the_point() -> None:
    d = await FakeIce().near(LAT, LNG)
    assert d is not None and d["safety"] == SAFETY and d["source"] == ICE_SOURCE
    assert [(s["name"], s["km"], s["cm"]) for s in d["stations"]] == [
        ("Unari, Sodankylä", 70.5, 17),
        ("Tornionjoki, Pello", 83.8, 20),
        ("Oijärvi", 98.9, 22),
    ]
    north = await FakeIce().near(69.04, 20.80)
    assert north is not None and north["stations"][0] == {
        "name": "Kilpisjärvi",
        "water": "Kilpisjärvi - Alajärvi",
        "lat": 69.0511,
        "lng": 20.7832,
        "km": 1.4,
        "cm": 17,
        "date": "2026-11-30",
    }
    everything = await FakeIce().near(LAT, LNG, km=400, limit=25)
    assert everything is not None and len(everything["stations"]) == 8
    assert await FakeIce().near(91.0, LNG) is None
