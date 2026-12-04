"""Ski areas from OpenSkiMap: the one-off build on a tiny made-up GeoJSON, the stream reader, the near and name lookups,
the fake, and the summary packaged with the server."""

import io
import json
import math
from importlib import resources
from typing import Any

import pytest

from findland_mcp.ski import DIFFICULTIES, FAKE_AREAS, KINDS, SKI_SOURCE, FakeSlopes, SkiMap, Slopes, find, fold, nearby
from findland_mcp.ski_build import dump, features, summarise, wanted

ROVANIEMI = (66.5039, 25.7294)
DEG_KM = 6371.0088 * math.pi / 180  # km in one degree of latitude, as km_between measures it
FI = [{"iso3166_1Alpha2": "FI", "iso3166_2": "FI-10"}]
SE = [{"iso3166_1Alpha2": "SE", "iso3166_2": "SE-BD"}]
NEAR_KEYS = ["name", "lat", "lng", "km", "runs", "byDifficulty", "downhillKm", "lifts", "longest", "website"]
AREA_KEYS = ["name", "lat", "lng", "runs", "byDifficulty", "downhillKm", "lifts", "longest", "website", "liftTypes", "nordicKm", "points"]


def area(
    i: str, name: str | None, lng: float, lat: float, skimap: tuple[int, ...] = (), sites: tuple[str, ...] = (), places: Any = FI
) -> dict[str, Any]:
    props = {
        "id": i,
        "name": name,
        "type": "skiArea",
        "status": "operating",
        "places": places,
        "sources": [{"type": "skimap.org", "id": s} for s in skimap] + [{"type": "openstreetmap", "id": f"way/{i}"}],
        "websites": list(sites),
        "viewportHint": {"center": [lng, lat]},
    }
    return {"properties": props, "type": "Feature", "geometry": {"type": "Point", "coordinates": [lng, lat]}}


def north(lng: float, lat: float, km: float) -> dict[str, Any]:
    """A straight line `km` long running north (positions are [lng, lat, elevation])."""
    return {"type": "LineString", "coordinates": [[lng, lat, 500.0], [lng, lat + km / DEG_KM, 400.0]]}


def run(
    i: str,
    name: str | None,
    areas: list[str],
    lng: float,
    lat: float,
    km: float,
    difficulty: str | None = "easy",
    uses: tuple[str, ...] = ("downhill",),
    ref: str | None = None,
    places: Any = FI,
    geometry: dict[str, Any] | None = None,
) -> dict[str, Any]:
    props = {
        "id": i,
        "type": "run",
        "name": name,
        "ref": ref,
        "uses": list(uses),
        "difficulty": difficulty,
        "status": "operating",
        "places": places,
        "skiAreas": [{"type": "Feature", "properties": {"id": a, "name": "x", "type": "skiArea"}} for a in areas],
    }
    return {"type": "Feature", "geometry": geometry or north(lng, lat, km), "properties": props}


def lift(
    i: str, name: str | None, areas: list[str], lng: float, lat: float, km: float, kind: str = "t-bar", status: str = "operating"
) -> dict[str, Any]:
    props = {
        "id": i,
        "type": "lift",
        "name": name,
        "ref": None,
        "liftType": kind,
        "status": status,
        "places": FI,
        "skiAreas": [{"type": "Feature", "properties": {"id": a, "name": "x", "type": "skiArea"}} for a in areas],
    }
    return {"type": "Feature", "geometry": north(lng, lat, km), "properties": props}


def collection(items: list[dict[str, Any]]) -> str:
    """OpenSkiMap's own layout: a header line, then one feature per line with the commas on lines of their own."""
    return '{"type": "FeatureCollection", "features":[\n' + "\n,\n".join(json.dumps(f, ensure_ascii=False) for f in items) + "\n]}"


# Testfell is two OpenSkiMap areas joined by their website; "Testfell - Otherhill" spans two resorts (two skimap.org
# ids), so its lifts go to whichever area is near. A Swedish area, an area outside the box, an unnamed area, an area
# with only cross-country trails and features that sit in nothing near are all here to be left out or placed.
AREAS = [
    area("a1", "Testfell Ski Resort", 24.80, 67.80, skimap=(101,), sites=("https://www.testfell.fi/",)),
    area("a2", "Testfell East", 24.83, 67.80, sites=("https://testfell.fi",)),
    area("b", "Otherhill", 25.70, 66.50, skimap=(202,)),
    area("w", "Testfell - Otherhill", 25.20, 67.10, skimap=(101, 202)),
    area("n", "Northmoor", 26.50, 68.50),
    area("u", None, 24.81, 67.81),
    area("s", "Swedish hill", 23.00, 67.00, places=SE),
    area("h", "Helsinki hill", 24.90, 60.20),
]
RUNS = [
    run("r1", "Long run", ["a1"], 24.800, 67.80, 1.0),
    run("r2", "Long run", ["a1"], 24.801, 67.80, 0.8),
    run("r3", None, ["a2"], 24.830, 67.80, 1.2, difficulty="intermediate", ref="3"),
    run("r4", "Siirtymä", ["a1"], 24.802, 67.80, 2.5, difficulty="novice"),
    run(
        "r5",
        "Piste outline",
        ["a1"],
        24.80,
        67.80,
        0,
        geometry={"type": "Polygon", "coordinates": [[[24.8, 67.8], [24.81, 67.8], [24.8, 67.81], [24.8, 67.8]]]},
    ),
    run("r6", "Valley loop", ["a2"], 24.83, 67.79, 3.0, difficulty=None, uses=("nordic",)),
    run("r7", None, [], 24.85, 67.83, 2.0, uses=("nordic", "hike")),
    run("r8", "Otherhill run", ["b"], 25.70, 66.50, 0.5, difficulty="advanced"),
    run("r9", "Far run", [], 27.00, 69.00, 1.0),
    run("r10", "Couloir", ["a1"], 24.803, 67.80, 0.3, difficulty="extreme"),
    run("r11", None, ["a1"], 24.804, 67.80, 0.2, difficulty=None),
    run("r12", "Over the border", ["a1"], 24.80, 67.80, 5.0, places=SE),
    run("r13", "Moor trail", ["n"], 26.50, 68.50, 4.0, uses=("nordic",)),
    run("r14", "Sled hill", ["a1"], 24.80, 67.80, 0.4, uses=("sled",)),
]
LIFTS = [
    lift("l1", "Big chair", ["a1"], 24.800, 67.795, 1.5, kind="chair_lift"),
    lift("l2", "Bridge T-bar", ["w"], 24.805, 67.79, 0.9),
    lift("l3", None, ["w"], 25.701, 66.501, 0.4, kind="platter"),
    lift("l4", "Old lift", ["a1"], 24.80, 67.80, 1.0, status="abandoned"),
    lift("l5", None, ["u"], 24.81, 67.81, 0.1, kind="magic_carpet"),
]


def build() -> dict[str, Any]:
    picked = {
        kind: [f for f in features(io.StringIO(collection(items)), chunk=97) if wanted(kind, f)]
        for kind, items in (("ski_areas", AREAS), ("runs", RUNS), ("lifts", LIFTS))
    }
    return summarise(picked["ski_areas"], picked["runs"], picked["lifts"], built="2026-12-04")


def test_the_build_joins_split_areas_places_spanning_lifts_and_counts_runs_by_difficulty() -> None:
    doc = build()
    assert [a["name"] for a in doc["areas"]] == ["Otherhill", "Testfell Ski Resort"]
    fell = doc["areas"][1]
    assert fell["id"] == "a1"
    assert fell["aka"] == ["Testfell East"]
    assert fell["website"] == "https://www.testfell.fi/"
    # r1 r2 r3 r4 r10 r11: the polygon, the sled run, the Swedish run and the far run are not counted
    assert fell["runs"] == 6
    assert fell["byDifficulty"] == {"novice": 1, "easy": 2, "intermediate": 1, "advanced": 0, "expert": 1, "freeride": 0, "other": 1}
    assert fell["downhillKm"] == 6.0
    assert fell["longest"] == {"name": "Long run", "km": 1.8}  # two segments of one name; the 2.5 km transfer is not a run
    # the chair, the spanning area's T-bar (near Testfell) and the unnamed area's carpet; the abandoned lift is not
    assert fell["lifts"] == 3
    assert fell["liftTypes"] == {"chair_lift": 1, "magic_carpet": 1, "t-bar": 1}
    assert fell["nordicKm"] == 5.0  # its own 3 km loop and the 2 km trail in no area within 10 km
    assert [(p["name"], p["kind"]) for p in fell["points"]] == [
        ("Big chair", "lift"),
        ("Bridge T-bar", "lift"),
        ("Magic carpet", "lift"),
        ("Long run", "easy"),
        ("Run 3", "intermediate"),
        ("Couloir", "expert"),
        ("Run", "run"),
    ]
    assert all(set(p) == {"name", "lat", "lng", "kind"} and p["kind"] in KINDS for p in fell["points"])
    assert 67.79 < fell["lat"] < 67.82 and 24.79 < fell["lng"] < 24.84


def test_the_build_keeps_a_spanning_name_only_where_it_names_the_area() -> None:
    other = build()["areas"][0]
    assert other["runs"] == 1 and other["byDifficulty"]["advanced"] == 1
    assert other["lifts"] == 1 and other["liftTypes"] == {"platter": 1}
    assert other["aka"] == ["Testfell - Otherhill"]
    assert other["website"] is None
    assert other["points"][0] == {"name": "Platter", "lat": round(66.501 + 0.4 / DEG_KM, 4), "lng": 25.701, "kind": "lift"}


def test_the_build_records_the_source_and_the_odbl_notice() -> None:
    doc = build()
    assert {k: doc["source"][k] for k in SKI_SOURCE} == SKI_SOURCE
    assert "OpenStreetMap contributors" in doc["source"]["attribution"]
    assert "Open Database License" in doc["source"]["notice"]
    assert doc["source"]["built"] == "2026-12-04"
    assert json.loads(dump(doc)) == doc


def test_the_stream_reader_reads_every_feature_at_any_chunk_size_and_stops_on_a_cut_file() -> None:
    text = collection(RUNS)
    want = json.loads(text)["features"]
    for chunk in (1, 7, 4096):
        assert list(features(io.StringIO(text), chunk=chunk)) == want
    assert list(features(io.StringIO('{"type":"FeatureCollection","features":[]}'))) == []
    assert list(features(io.StringIO('{"type":"FeatureCollection"}'))) == []
    with pytest.raises(ValueError, match="ends inside a feature"):
        list(features(io.StringIO(text[:-200]), chunk=50))


async def test_near_lists_the_closest_areas_first_with_distances() -> None:
    slopes: Slopes = FakeSlopes()
    got = await slopes.near(*ROVANIEMI, km=300, limit=6)
    assert got is not None and got["source"] == SKI_SOURCE
    names = [a["name"] for a in got["areas"]]
    assert names == ["Ounasvaara", "Ylläs", "Levi"]
    kms = [a["km"] for a in got["areas"]]
    assert kms == sorted(kms) and kms[0] < 5 and all(k == round(k, 1) for k in kms)
    assert list(got["areas"][0]) == NEAR_KEYS
    assert got["areas"][0]["byDifficulty"] == dict(zip(DIFFICULTIES, (0, 2, 7, 0, 0, 0, 5), strict=True))
    near = await slopes.near(*ROVANIEMI)
    assert near is not None and [a["name"] for a in near["areas"]] == ["Ounasvaara"]
    one = await slopes.near(*ROVANIEMI, km=300, limit=1)
    assert one is not None and len(one["areas"]) == 1
    nothing = await slopes.near(60.17, 24.94)
    assert nothing == {"areas": [], "source": SKI_SOURCE}
    assert await slopes.near(float("nan"), 25.0) is None
    assert await slopes.near(95.0, 25.0) is None


def test_near_cuts_odd_distances_and_limits() -> None:
    wide = nearby(FAKE_AREAS, *ROVANIEMI, km=10_000, limit=500)
    assert wide is not None and len(wide["areas"]) == 3 and wide["areas"][-1]["km"] <= 300
    tiny = nearby(FAKE_AREAS, *ROVANIEMI, km=0, limit=0)
    assert tiny is not None and [a["name"] for a in tiny["areas"]] == []
    here = nearby(FAKE_AREAS, 66.505, 25.7926, km=0, limit=0)  # at Ounasvaara itself: 1 km and 1 area at least
    assert here is not None and [(a["name"], a["km"]) for a in here["areas"]] == [("Ounasvaara", 0.0)]


@pytest.mark.parametrize(
    ("asked", "name"),
    [
        ("levi", "Levi"),
        ("LEVI", "Levi"),
        ("le", "Levi"),
        ("ylläs", "Ylläs"),
        ("Yllas", "Ylläs"),
        ("YLLÄS", "Ylläs"),
        ("  ylläs!  ", "Ylläs"),
        ("Äkäslompolo", "Ylläs"),
        ("akaslompolo", "Ylläs"),
        ("ounasvaara", "Ounasvaara"),
        ("Totto", "Ounasvaara"),
    ],
)
async def test_area_finds_a_name_any_case_with_or_without_accents(asked: str, name: str) -> None:
    got = await FakeSlopes().area(asked)
    assert got is not None and got["name"] == name
    assert list(got) == AREA_KEYS
    assert "km" not in got


@pytest.mark.parametrize("asked", ["", "   ", "--", "rovaniemi", "xq", "Helsinki"])
async def test_area_is_none_for_a_name_it_does_not_hold(asked: str) -> None:
    assert await FakeSlopes().area(asked) is None


def test_the_whole_name_beats_a_word_and_equal_fits_go_to_the_bigger_area() -> None:
    hills = [
        {"name": "Levi Kids Hill", "lat": 67.8, "lng": 24.8, "downhillKm": 1.0},
        {"name": "Levi", "lat": 67.8, "lng": 24.8, "downhillKm": 50.0},
        {"name": "Pyhä", "lat": 67.0, "lng": 27.2, "downhillKm": 15.0, "aka": ["Pyhätunturi - Luosto"]},
        {"name": "Luosto", "lat": 67.1, "lng": 26.9, "downhillKm": 7.6, "aka": ["Pyhätunturi - Luosto"]},
    ]
    assert (find(hills, "levi") or {}).get("name") == "Levi"
    assert (find(hills, "hill") or {}).get("name") == "Levi Kids Hill"
    assert (find(hills, "pyhä-luosto") or {}).get("name") == "Pyhä"
    assert (find(hills, "luosto") or {}).get("name") == "Luosto"
    assert fold("Pyhätunturi - Luosto") == "pyhatunturi luosto"


async def test_the_live_class_reads_a_given_summary_and_is_none_when_it_is_broken() -> None:
    good = json.dumps({"areas": [FAKE_AREAS[0], {"name": "", "lat": 1, "lng": 1}, {"name": "No point"}, "junk"]})
    slopes = SkiMap(raw=good)
    assert slopes.areas() is not None and len(slopes.areas() or []) == 1
    assert ((await slopes.area("levi")) or {}).get("name") == "Levi"
    for broken in ("not json", "[]", '{"areas": {}}'):
        dead = SkiMap(raw=broken)
        assert await dead.near(*ROVANIEMI) is None
        assert await dead.area("levi") is None


def test_the_packaged_summary_is_small_and_carries_the_licence() -> None:
    raw = (resources.files("findland_mcp") / "data" / "ski_lapland.json").read_bytes()
    assert len(raw) < 150_000
    doc = json.loads(raw)
    assert {k: doc["source"][k] for k in SKI_SOURCE} == SKI_SOURCE
    assert "OpenStreetMap contributors" in doc["source"]["attribution"]
    assert "Open Database License" in doc["source"]["notice"]
    for a in doc["areas"]:
        assert 65.5 <= a["lat"] <= 70.1 and 20.5 <= a["lng"] <= 30.0
        assert a["runs"] == sum(a["byDifficulty"].values())
        assert a["lifts"] == sum(a["liftTypes"].values())
        assert a["runs"] or a["lifts"]
        assert len(a["points"]) <= 12 and all(p["kind"] in KINDS and p["name"] for p in a["points"])


@pytest.mark.parametrize(
    ("asked", "name"),
    [
        ("levi", "Levi"),
        ("ylläs", "Ylläs"),
        ("pyhä", "Pyhä"),
        ("luosto", "Luosto"),
        ("pyhä-luosto", "Pyhä"),
        ("saariselkä", "Saariselkä"),
        ("ounasvaara", "Ounasvaara"),
    ],
)
async def test_the_packaged_summary_has_the_big_lapland_resorts(asked: str, name: str) -> None:
    got = await SkiMap().area(asked)
    assert got is not None and got["name"] == name
    assert got["runs"] > 0 and got["lifts"] > 0 and got["downhillKm"] > 1
    assert got["points"]


async def test_the_packaged_summary_answers_near_rovaniemi() -> None:
    got = await SkiMap().near(*ROVANIEMI)
    assert got is not None and got["source"] == SKI_SOURCE
    assert got["areas"][0]["name"] == "Ounasvaara" and got["areas"][0]["km"] < 5
