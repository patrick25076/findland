"""Ski areas in Finnish Lapland with their runs by difficulty and their lifts, from OpenSkiMap (built from OpenStreetMap).
The numbers come from a summary packaged with the server, data/ski_lapland.json, written once by
`python -m findland_mcp.ski_build`. Nothing is fetched at run time and nothing about a person leaves the server.
Licence: © OpenStreetMap contributors, OpenSkiMap.org, under the Open Database Licence (ODbL) 1.0. Every answer
carries SKI_SOURCE. The summary is a derived database, so it stays under ODbL, and the script that makes it ships with it.
A run is one mapped piste segment, so a resort's run count is higher than the slope count in its brochure. Whether a
run or lift is open today is not in here: that needs the resorts' own permission.
"""

import json
import math
import time
import unicodedata
from collections.abc import Iterable, Mapping
from importlib import resources
from typing import Any, Final, Protocol

from findland_mcp.log import emit

SKI_SOURCE: Final = {"name": "OpenSkiMap (OpenStreetMap contributors)", "url": "https://openskimap.org/", "licence": "ODbL 1.0"}
DATA: Final = "ski_lapland.json"
DIFFICULTIES: Final = ("novice", "easy", "intermediate", "advanced", "expert", "freeride", "other")  # "other": not graded
# A map point's kind: "lift", a run's difficulty, or "run" when the run is not graded.
KINDS: Final = ("lift", "novice", "easy", "intermediate", "advanced", "expert", "freeride", "run")
MAX_KM: Final = 300.0
MAX_LIMIT: Final = 20
MAX_NAME: Final = 80
MAX_QUERY: Final = 100
EARTH_KM: Final = 6371.0088


def clean(value: object, limit: int = MAX_NAME) -> str:
    """Text from OpenStreetMap is untrusted: one line, printable characters only, at most `limit` of them."""
    if not isinstance(value, str):
        return ""
    return "".join(ch for ch in " ".join(value.split()) if ch.isprintable())[:limit].strip()


def number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return float(value)


def point(lat: object, lng: object) -> tuple[float, float] | None:
    y, x = number(lat), number(lng)
    if y is None or x is None or not (-90 <= y <= 90 and -180 <= x <= 180):
        return None
    return y, x


def km_between(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance (haversine)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(min(1.0, h)))


def fold(text: object) -> str:
    """A name for matching: any case, accents dropped, punctuation read as spaces ("Ylläs" and "YLLAS" fold alike)."""
    if not isinstance(text, str):
        return ""
    plain = "".join(ch for ch in unicodedata.normalize("NFKD", text[:MAX_QUERY]) if not unicodedata.combining(ch))
    return " ".join("".join(ch if ch.isalnum() else " " for ch in plain.casefold()).split())


def summary(area: Mapping[str, Any], km: float | None = None) -> dict[str, Any]:
    """The fields every answer shows for an area, with its distance when `km` is given."""
    where: dict[str, Any] = {"name": area["name"], "lat": area["lat"], "lng": area["lng"]}
    if km is not None:
        where["km"] = round(km, 1)
    return {
        **where,
        "runs": area.get("runs") or 0,
        "byDifficulty": {d: (area.get("byDifficulty") or {}).get(d, 0) for d in DIFFICULTIES},
        "downhillKm": area.get("downhillKm") or 0.0,
        "lifts": area.get("lifts") or 0,
        "longest": area.get("longest") or None,
        "website": area.get("website") or None,
    }


def detail(area: Mapping[str, Any]) -> dict[str, Any]:
    """One area in full: the summary, the lifts by type, the cross-country km and up to 12 points for a map."""
    return {
        **summary(area),
        "liftTypes": dict(area.get("liftTypes") or {}),
        "nordicKm": area.get("nordicKm") or 0.0,
        "points": [dict(p) for p in area.get("points") or []],
    }


def nearby(areas: Iterable[Mapping[str, Any]], lat: float, lng: float, km: float = 60, limit: int = 6) -> dict[str, Any] | None:
    """The areas whose centre is within `km` of the point, nearest first, at most `limit`; None for a point that is not
    one. `km` is cut to 1..300 and `limit` to 1..20."""
    here = point(lat, lng)
    if here is None:
        return None
    asked = number(km)
    reach = 60.0 if asked is None else max(1.0, min(asked, MAX_KM))
    count = max(1, min(int(limit), MAX_LIMIT))
    placed = sorted(((km_between(here[0], here[1], a["lat"], a["lng"]), a) for a in areas), key=lambda p: (p[0], p[1]["name"]))
    return {"areas": [summary(a, d) for d, a in placed if d <= reach][:count], "source": SKI_SOURCE}


def name_rank(words: list[str], name: object) -> int | None:
    """How well a folded query fits a name: 0 the whole name, 1 every word whole, 2 every word as the start of a word,
    3 inside the name with the spaces dropped (4 letters or more); None when it does not fit."""
    have = fold(name).split()
    if not have:
        return None
    if have == words:
        return 0
    if all(w in have for w in words):
        return 1
    if all(any(h.startswith(w) for h in have) for w in words):
        return 2
    if len("".join(words)) >= 4 and "".join(words) in "".join(have):
        return 3
    return None


def find(areas: Iterable[Mapping[str, Any]], name: str) -> dict[str, Any] | None:
    """The area a name means, any case, with or without accents ("levi", "ylläs", "PYHA"). The whole name beats every
    word of it, which beats the starts of words; the area's own name counts before its other names (the OpenStreetMap
    names of its parts, such as "Ylläs Ski Resort, Äkäslompolo"); among equal fits the area with more downhill km wins."""
    words = fold(name).split()[:6]
    if not words:
        return None
    best: tuple[int, float, int, str] | None = None
    picked: Mapping[str, Any] | None = None
    for a in areas:
        ranks = [name_rank(words, a["name"])] + [None if r is None else r + 4 for r in (name_rank(words, n) for n in a.get("aka") or [])]
        fits = [r for r in ranks if r is not None]
        if not fits:
            continue
        key = (min(fits), -(a.get("downhillKm") or 0.0), -(a.get("lifts") or 0), a["name"])
        if best is None or key < best:
            best, picked = key, a
    return detail(picked) if picked is not None else None


def parse(raw: object) -> list[dict[str, Any]] | None:
    """The summary's areas, each with a name and a real point (others are dropped); None when the document is unreadable."""
    try:
        doc = json.loads(raw) if isinstance(raw, (str, bytes)) else raw
    except ValueError:
        return None
    areas = doc.get("areas") if isinstance(doc, dict) else None
    if not isinstance(areas, list):
        return None
    return [a for a in areas if isinstance(a, dict) and clean(a.get("name")) and point(a.get("lat"), a.get("lng"))]


def packaged() -> str | None:
    try:
        return (resources.files("findland_mcp") / "data" / DATA).read_text(encoding="utf-8")
    except (OSError, ValueError):
        return None


class Slopes(Protocol):
    async def near(self, lat: float, lng: float, km: float = 60, limit: int = 6) -> dict[str, Any] | None: ...

    async def area(self, name: str) -> dict[str, Any] | None: ...


class SkiMap:
    """The packaged summary, read on first use and kept for the life of the process. No network. `raw` replaces the
    packaged file (tests). An unreadable summary gives None, never an error."""

    def __init__(self, raw: str | bytes | None = None) -> None:
        self._raw = raw
        self._areas: list[dict[str, Any]] | None = None
        self._loaded = False

    def areas(self) -> list[dict[str, Any]] | None:
        if not self._loaded:
            self._loaded = True
            started = time.monotonic()
            self._areas = parse(self._raw if self._raw is not None else packaged())
            emit(
                "data.load",
                {
                    "service": "openskimap",
                    "what": DATA,
                    "areas": len(self._areas or []),
                    "ms": round((time.monotonic() - started) * 1000),
                    "outcome": "ok" if self._areas is not None else "unreadable",
                },
            )
        return self._areas

    async def near(self, lat: float, lng: float, km: float = 60, limit: int = 6) -> dict[str, Any] | None:
        areas = self.areas()
        return None if areas is None else nearby(areas, lat, lng, km, limit)

    async def area(self, name: str) -> dict[str, Any] | None:
        areas = self.areas()
        return None if areas is None else find(areas, name)


def _fake(
    name: str, lat: float, lng: float, runs: tuple[int, ...], km: float, longest: tuple[str, float], lifts: dict[str, int], **more: Any
) -> dict[str, Any]:
    return {
        "name": name,
        "lat": lat,
        "lng": lng,
        "runs": sum(runs),
        "byDifficulty": dict(zip(DIFFICULTIES, runs, strict=True)),
        "downhillKm": km,
        "longest": {"name": longest[0], "km": longest[1]},
        "lifts": sum(lifts.values()),
        "liftTypes": lifts,
        **more,
    }


# Three areas of the packaged summary (OpenSkiMap, 4 Dec 2026), trimmed to 3 map points each, for the preview and tests.
FAKE_AREAS: Final[tuple[dict[str, Any], ...]] = (
    _fake(
        "Levi",
        67.7864,
        24.8487,
        (26, 64, 48, 6, 0, 0, 0),
        50.3,
        ("Run 8.4", 2.0),
        {"t-bar": 10, "chair_lift": 6, "platter": 5, "magic_carpet": 4, "gondola": 2},
        aka=["Levin hiihtokeskus, Levi Ski Resort"],
        website="https://www.levi.fi/",
        nordicKm=126.5,
        points=[
            {"name": "South tuolihissi, South chairlift", "lat": 67.7756, "lng": 24.8606, "kind": "lift"},
            {"name": "Gondoli 2000, Gondola 2000", "lat": 67.7855, "lng": 24.8396, "kind": "lift"},
            {"name": "Run 8.4", "lat": 67.7742, "lng": 24.8614, "kind": "easy"},
        ],
    ),
    _fake(
        "Ylläs",
        67.5631,
        24.23,
        (22, 86, 34, 8, 0, 0, 0),
        52.7,
        ("Ylipitkä", 2.8),
        {"t-bar": 10, "platter": 9, "magic_carpet": 3, "chair_lift": 2, "gondola": 1, "rope_tow": 1},
        aka=["Ylläs Ski Resort, Ylläsjärvi", "Ylläs Ski Resort, Äkäslompolo"],
        website="https://ski.yllas.fi/",
        nordicKm=171.2,
        points=[
            {"name": "Ylläs 1 Gondoli", "lat": 67.5586, "lng": 24.2384, "kind": "lift"},
            {"name": "Huippu", "lat": 67.5606, "lng": 24.2371, "kind": "lift"},
            {"name": "Länsiraja", "lat": 67.549, "lng": 24.2378, "kind": "lift"},
        ],
    ),
    _fake(
        "Ounasvaara",
        66.505,
        25.7926,
        (0, 2, 7, 0, 0, 0, 5),
        5.5,
        ("Easy east", 1.3),
        {"t-bar": 2, "chair_lift": 1, "platter": 1},
        aka=["Ounasvaara Ski Resort", "Ounasvaaran laskettelukeskus (Totto), Ounasvaara Ski Resort (Totto)"],
        website="https://ounasvaara.fi/",
        nordicKm=155.2,
        points=[
            {"name": "Tuolihissi", "lat": 66.5042, "lng": 25.7874, "kind": "lift"},
            {"name": "Tottohissi", "lat": 66.5033, "lng": 25.8029, "kind": "lift"},
            {"name": "Ounashissi", "lat": 66.5071, "lng": 25.7877, "kind": "lift"},
        ],
    ),
)


class FakeSlopes:
    """FAKE_AREAS, answered like the packaged summary."""

    async def near(self, lat: float, lng: float, km: float = 60, limit: int = 6) -> dict[str, Any] | None:
        return nearby(FAKE_AREAS, lat, lng, km, limit)

    async def area(self, name: str) -> dict[str, Any] | None:
        return find(FAKE_AREAS, name)
