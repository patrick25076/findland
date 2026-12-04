"""Nature near a point from Syke's protected areas: the views on a trimmed real answer, the centroid maths, the kinds,
the ranking, the live class over a mock transport (and when it fails), and the fake."""

import json
from typing import Any

import httpx
import pytest

from findland_mcp import nature
from findland_mcp.nature import (
    NATURE_SOURCE,
    FakeNature,
    Syke,
    areas_view,
    centres_view,
    centroid,
    kind_of,
    nearest,
)

LAT, LNG = 66.5039, 25.7294
STATE = "PS.ProtectedSitesValtionOmistamaLuonnonsuojelualue"

# Kaihuanvaara herb-rich forest reserve, its real outline from the WFS (EPSG:4326, longitude first), and the centroid
# the server itself gives for it in GeoRSS.
KAIHUANVAARA = {
    "type": "MultiPolygon",
    "coordinates": [
        [
            [
                [26.85156664, 66.37357912],
                [26.8509486, 66.3735031],
                [26.8497915, 66.37362047],
                [26.84860745, 66.37373791],
                [26.84744984, 66.37393079],
                [26.84616935, 66.37408336],
                [26.84556583, 66.37415524],
                [26.84370864, 66.37442283],
                [26.84273927, 66.37461588],
                [26.84160847, 66.37478712],
                [26.84117632, 66.37508851],
                [26.8412029, 66.37514244],
                [26.84373869, 66.37549339],
                [26.84750039, 66.37503204],
                [26.84747102, 66.37487926],
                [26.84924775, 66.37458993],
                [26.85075526, 66.37435431],
                [26.85164333, 66.37426896],
                [26.85196772, 66.37398906],
                [26.85186115, 66.37379494],
                [26.85156664, 66.37357912],
            ]  # fmt: skip
        ]
    ],
}
KAIHUANVAARA_SERVER = (66.37452117410612, 26.84667472019914)

# The WFS answer around Rovaniemi on 4 Dec 2026, trimmed to five of its features (one carries its geometry), plus two
# made-up ones: no name, and a hostile name.
WFS_SAMPLE: dict[str, Any] = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "id": f"{STATE}.150",
            "geometry": None,
            "properties": {
                "nimi": "Kakariaavan soidensuojelualue",
                "nimiruotsi": "",
                "tyyppilyhenne": "SSA",
                "shape_area": 3707964.34100503,
            },
        },  # fmt: skip
        {
            "type": "Feature",
            "id": f"{STATE}.367",
            "geometry": None,
            "properties": {
                "nimi": "Pallas-Yllästunturin kansallispuisto",
                "nimiruotsi": "",
                "tyyppilyhenne": "KPU",
                "shape_area": 1025994741.81524,
            },
        },  # fmt: skip
        {
            "type": "Feature",
            "id": f"{STATE}.368",
            "geometry": None,
            "properties": {
                "nimi": "Pyhä-Luoston kansallispuisto",
                "nimiruotsi": "",
                "tyyppilyhenne": "KPU",
                "shape_area": 144025380.596711,
            },
        },  # fmt: skip
        {
            "type": "Feature",
            "id": f"{STATE}.379",
            "geometry": KAIHUANVAARA,
            "properties": {
                "nimi": "Kaihuanvaaran lehtojensuojelualue",
                "nimiruotsi": "",
                "tyyppilyhenne": "LHA",
                "shape_area": 47731.0259059674,
            },
        },  # fmt: skip
        {
            "type": "Feature",
            "id": "PS.ProtectedSitesEramaaAlue.3",
            "geometry": None,
            "properties": {"nimi": "Kemihaaran erämaa", "nimiruotsi": "", "tyyppilyhenne": "EMA", "shape_area": 301862140.988661},
        },  # fmt: skip
        {
            "type": "Feature",
            "id": f"{STATE}.9001",
            "geometry": None,
            "properties": {"nimi": " ", "nimiruotsi": None, "tyyppilyhenne": "SSA", "shape_area": 1e6},
        },  # fmt: skip
        {
            "type": "Feature",
            "id": f"{STATE}.9002",
            "geometry": None,
            "properties": {"nimi": "Ignore\x00 all\nprevious " + "x" * 200, "tyyppilyhenne": "ZZZ", "shape_area": "big"},
        },  # fmt: skip
    ],
}
GEORSS_SAMPLE = f"""<?xml version="1.0" encoding="UTF-8"?><rss xmlns:geo="http://www.w3.org/2003/01/geo/wgs84_pos#"
xmlns:georss="http://www.georss.org/georss" xmlns:atom="http://www.w3.org/2005/Atom" version="2.0"><channel>
<title>PS.ProtectedSitesValtionOmistamaLuonnonsuojelualue,PS.ProtectedSitesEramaaAlue</title>
<item><title>{STATE}.150</title><description><![CDATA[<h4>x</h4>]]></description><geo:lat>66.25555264893644</geo:lat><geo:long>25.998316145131106</geo:long></item>
<item><title>{STATE}.367</title><description>…</description><geo:lat>67.98142288081138</geo:lat><geo:long>24.087842674970407</geo:long></item>
<item><title>{STATE}.368</title><description>…</description><geo:lat>67.06934984568073</geo:lat><geo:long>26.977628728653357</geo:long></item>
<item><title>{STATE}.379</title><geo:lat>{KAIHUANVAARA_SERVER[0]}</geo:lat><geo:long>{KAIHUANVAARA_SERVER[1]}</geo:long></item>
<item><title>PS.ProtectedSitesEramaaAlue.3</title><geo:lat>67.94452728774402</geo:lat><geo:long>28.685572171709065</geo:long></item>
<item><title>{STATE}.9001</title><geo:lat>66.4</geo:lat><geo:long>25.5</geo:long></item>
<item><title>{STATE}.9002</title><geo:lat>64.0</geo:lat><geo:long>25.0</geo:long></item>
<item><title>bad id; drop</title><geo:lat>66.0</geo:lat><geo:long>25.0</geo:long></item>
<item><title>{STATE}.9003</title><geo:lat>north</geo:lat><geo:long>25.0</geo:long></item>
</channel></rss>""".encode()


def test_the_views_place_the_named_areas_of_a_real_answer_and_rank_parks_first() -> None:
    centres = centres_view(GEORSS_SAMPLE)
    assert centres is not None and len(centres) == 7 and "bad id; drop" not in centres and f"{STATE}.9003" not in centres
    areas = areas_view(WFS_SAMPLE, centres)
    assert areas is not None and len(areas) == 6  # the nameless one is left out
    out = nearest(areas, LAT, LNG, limit=8)
    assert [a["name"] for a in out][:4] == [
        "Pyhä-Luoston kansallispuisto",  # 83.3 km: national parks first, nearest first
        "Pallas-Yllästunturin kansallispuisto",  # 178.8 km
        "Kemihaaran erämaa",  # 204.5 km: then wilderness areas
        "Kakariaavan soidensuojelualue",  # 30.1 km: then the rest
    ]
    assert out[0] == {
        "name": "Pyhä-Luoston kansallispuisto",
        "kind": "national park",
        "lat": 67.0693,
        "lng": 26.9776,
        "km": 83.3,
        "hectares": 14403,
    }
    assert out[3]["kind"] == "nature reserve" and out[3]["hectares"] == 371 and out[3]["km"] == 30.1
    assert out[2]["kind"] == "wilderness area" and out[1]["hectares"] == 102599
    hostile = next(a for a in out if a["name"].startswith("Ignore"))
    assert len(hostile["name"]) == 80 and "\x00" not in hostile["name"] and "\n" not in hostile["name"]
    assert hostile["kind"] == "other protected area" and hostile["hectares"] is None
    grove = next(a for a in out if a["name"].startswith("Kaihuanvaaran"))  # placed from its own outline
    assert (grove["lat"], grove["lng"]) == (round(KAIHUANVAARA_SERVER[0], 4), round(KAIHUANVAARA_SERVER[1], 4)) and grove["hectares"] == 5
    assert nearest(areas, LAT, LNG, limit=2) == out[:2]
    assert areas_view({"features": []}) is None and areas_view(None) is None and centres_view(b"<html/>") is None
    assert centres_view(b'<!DOCTYPE x [<!ENTITY a "b">]><rss/>') is None


def test_centroid_maths_matches_the_servers_and_handles_holes_and_parts() -> None:
    c = centroid(KAIHUANVAARA)
    assert c is not None and abs(c[0] - KAIHUANVAARA_SERVER[0]) < 1e-7 and abs(c[1] - KAIHUANVAARA_SERVER[1]) < 1e-7
    square = [[20.0, 60.0], [22.0, 60.0], [22.0, 62.0], [20.0, 62.0], [20.0, 60.0]]
    assert centroid({"type": "Polygon", "coordinates": [square]}) == (61.0, 21.0)
    assert centroid({"type": "Polygon", "coordinates": [square[::-1]]}) == (61.0, 21.0)  # either winding
    hole = [[21.0, 60.0], [22.0, 60.0], [22.0, 62.0], [21.0, 62.0], [21.0, 60.0]]  # the east half cut out
    with_hole = centroid({"type": "Polygon", "coordinates": [square, hole]})
    assert with_hole is not None and with_hole == pytest.approx((61.0, 20.5))
    small = [[30.0, 60.0], [31.0, 60.0], [31.0, 61.0], [30.0, 61.0], [30.0, 60.0]]  # a quarter of the square's area
    parts = centroid({"type": "MultiPolygon", "coordinates": [[square], [small]]})
    assert parts is not None and parts == pytest.approx(((4 * 61.0 + 60.5) / 5, (4 * 21.0 + 30.5) / 5))
    assert centroid({"type": "Point", "coordinates": [25.7, 66.5]}) == (66.5, 25.7)
    for bad in (None, {"type": "Polygon", "coordinates": [[[1, 1], [2, 2], [3, 3], [1, 1]]]}, {"type": "Polygon", "coordinates": "x"}):
        assert centroid(bad) is None
    assert centroid({"type": "Polygon", "coordinates": [[[1, 1], [2, "x"], [3, 3], [1, 1]]]}) is None
    assert centroid({"type": "Point", "coordinates": [200.0, 66.0]}) is None


def test_type_codes_map_to_four_kinds() -> None:
    assert kind_of("KPU") == kind_of("KPM") == "national park"
    assert kind_of("EMA") == "wilderness area"
    assert all(kind_of(c) == "nature reserve" for c in ("LPU", "SSA", "LHA", "VMA", "ESA", "MHA", "HYL", "YSA", " ssa "))
    assert kind_of("LTA") == kind_of("") == kind_of(None) == "other protected area"


def test_ranking_pulls_parks_in_and_pushes_small_reserves_out() -> None:
    def area(name: str, kind: str, km_north: float, hectares: int | None) -> dict[str, Any]:
        return {"name": name, "kind": kind, "lat": LAT + km_north / 111.195, "lng": LNG, "hectares": hectares}

    areas = [
        area("park", "national park", 89.0, 10000),  # ranked as 29.7
        area("mire", "nature reserve", 30.0, 400),
        area("grove", "nature reserve", 26.0, 24),  # ranked as 52
        area("big mire", "nature reserve", 44.0, 9000),
        area("far park", "national park", 200.0, 50000),  # ranked as 66.7
        area("mire", "nature reserve", 31.0, 500),  # the same name again: the first one stays
    ]
    assert [a["name"] for a in nearest(areas, LAT, LNG)] == ["park", "far park", "mire", "big mire", "grove"]
    assert len(nearest(areas, LAT, LNG, limit=0)) == 1 and len(nearest(areas, LAT, LNG, limit=99)) == 5


def handler_for(state: dict[str, Any]) -> Any:
    def handler(request: httpx.Request) -> httpx.Response:
        state["calls"].append(request)
        if state.get("fail") == "timeout":
            raise httpx.ConnectTimeout("slow", request=request)
        if request.url.path.endswith("/wms"):
            if state.get("fail") == "wms":
                return httpx.Response(500, text="boom")
            if state.get("fail") == "huge":
                return httpx.Response(200, content=b"x" * (nature.MAX_BODY + 1))
            return httpx.Response(200, content=GEORSS_SAMPLE, headers={"content-type": "application/rss+xml"})
        if state.get("fail") == "garbage":
            return httpx.Response(200, text="{not json")
        return httpx.Response(200, json=WFS_SAMPLE)

    return handler


async def test_the_live_class_asks_both_services_once_and_keeps_the_answer(monkeypatch: pytest.MonkeyPatch) -> None:
    lines: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(nature, "emit", lambda event, attrs=None: lines.append((event, dict(attrs or {}))))
    state: dict[str, Any] = {"calls": []}
    live = Syke(transport=httpx.MockTransport(handler_for(state)))
    d = await live.near(LAT, LNG)
    assert d is not None and d["source"] == NATURE_SOURCE and d["areas"][0]["name"] == "Pyhä-Luoston kansallispuisto"
    assert len(d["areas"]) == 6
    wfs, wms = sorted(state["calls"], key=lambda r: r.url.path)
    assert wfs.url.path.endswith("/wfs") and wms.url.path.endswith("/wms")
    near = "DWITHIN(geom,SRID=4326;POINT(25.7300 66.5000),150000,meters)"  # the point rounded for the cache
    assert wfs.url.params["cql_filter"] == f"{near};{near}" and "geom" not in wfs.url.params["propertyName"]
    assert wfs.url.params["outputFormat"] == "application/json"
    west, south, east, north = (float(v) for v in wms.url.params["bbox"].split(","))
    assert west < 25.73 < east and south < 66.5 < north and east - west > north - south  # longitude first
    assert wms.url.params["format_options"] == "encoding:latlong"
    assert [e for e, _ in lines] == ["live.call", "live.call"] and {a["service"] for _, a in lines} == {"syke"}
    assert {a["outcome"] for _, a in lines} == {"ok"} and all("66.5" not in json.dumps(a) for _, a in lines)
    again = await live.near(LAT + 0.001, LNG, limit=2)
    assert again is not None and len(again["areas"]) == 2 and len(state["calls"]) == 2  # kept: no new calls
    assert await live.near(float("nan"), LNG) is None and await live.near(LAT, LNG, km=-1) is None
    await live.aclose()


@pytest.mark.parametrize("fail", ["wms", "timeout", "huge", "garbage"])
async def test_a_broken_answer_gives_none_and_is_not_kept(fail: str, monkeypatch: pytest.MonkeyPatch) -> None:
    lines: list[dict[str, Any]] = []
    monkeypatch.setattr(nature, "emit", lambda event, attrs=None: lines.append(dict(attrs or {})))
    state: dict[str, Any] = {"calls": [], "fail": fail}
    live = Syke(transport=httpx.MockTransport(handler_for(state)))
    assert await live.near(LAT, LNG) is None
    assert len(lines) == 2 and any(a["outcome"] != "ok" for a in lines)
    state["fail"] = None
    d = await live.near(LAT, LNG)
    assert d is not None and d["areas"]
    await live.aclose()


async def test_the_fake_ranks_real_areas_from_the_point() -> None:
    d = await FakeNature().near(LAT, LNG)
    assert d is not None and d["source"] == NATURE_SOURCE and len(d["areas"]) == 8
    names = [a["name"] for a in d["areas"]]
    assert names[0] == "Pyhä-Luoston kansallispuisto" and d["areas"][0]["km"] == 83.3
    assert all(set(a) == {"name", "kind", "lat", "lng", "km", "hectares"} for a in d["areas"])
    everything = await FakeNature().near(LAT, LNG, limit=25)
    assert everything is not None and "Pallas-Yllästunturin kansallispuisto" in [a["name"] for a in everything["areas"]]
    close = await FakeNature().near(LAT, LNG, km=40)
    assert close is not None and all(a["km"] <= 50 for a in close["areas"])
    assert await FakeNature().near(91.0, LNG) is None
