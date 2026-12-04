"""National parks, nature reserves and wilderness areas near a point, from the Finnish Environment Institute's open
dataset "Luonnonsuojelu- ja erämaa-alueet" (Syke; the data on state land is Metsähallitus's). CC BY 4.0, no key.
Licence checked on 4 Dec 2026 on the dataset page (NATURE_SOURCE["url"]: "This Syke's dataset can be used according
to open data license (CC BY 4.0)") and on Syke's licence page https://www.syke.fi/fi/ymparistotieto/kayttolupa-ja-vastuut
("Creative Commons Nimeä 4.0 Kansainvälinen"). Credit: "Luonnonsuojelu- ja erämaa-alueet / Lähde: Syke, Metsähallitus".
Two layers of Syke's INSPIRE protected-sites service are read: the state-owned nature reserves (every national park,
strict nature reserve, mire, herb-rich forest and old-forest reserve) and the wilderness areas. Reserves on private land
(about 10,000 mostly small sites) are left out.
Two small requests, side by side: the names, type codes and areas as GeoJSON from the WFS without geometry, and each
area's centroid from the same server's WMS as GeoRSS (encoding "latlong" writes the centroid as geo:lat/geo:long). The
geometry itself is never asked for: around Rovaniemi it is 23 MB and 30 seconds. Both ask the server for the areas that
reach within `km` of the point (DWITHIN on the area's edge, in metres), so a big park counts when its edge is near even
if its centre is farther. `km` in the answer is always to the centre.
Rules: nothing about a person is sent, only the point. Fail-soft: a slow, broken or too big answer gives None, never an
error, never a wait past `timeout`. Every outside value is untrusted: names are cleaned and cut, numbers checked.
Answers are kept 24 hours per point rounded to 0.01 degree. One log line per outside call, with no place in it.
"""

import asyncio
import json
import math
import re
import time
from collections.abc import Callable, Mapping
from typing import Any, Final, Protocol
from xml.etree import ElementTree as ET

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit

WFS_URL: Final = "https://paikkatiedot.ymparisto.fi/geoserver/inspire_ps/wfs"
WMS_URL: Final = "https://paikkatiedot.ymparisto.fi/geoserver/inspire_ps/wms"
NATURE_SOURCE: Final = {
    "name": "SYKE and Metsähallitus",
    "url": "https://ckanfeo.ymparisto.fi/en/dataset/luonnonsuojelu-ja-eramaa-alueet",
    "licence": "CC BY 4.0",
}
LAYERS: Final = (
    "inspire_ps:PS.ProtectedSitesValtionOmistamaLuonnonsuojelualue",  # state-owned nature reserves, national parks too
    "inspire_ps:PS.ProtectedSitesEramaaAlue",  # wilderness areas (erämaa-alueet)
)
FIELDS: Final = "nimi,nimiruotsi,tyyppilyhenne,shape_area"  # Finnish name, Swedish name, type code, area in m² (EPSG:3067)
# The type codes (tyyppilyhenne) the two layers use, all of Finland, 4 Dec 2026. Any other code is "other protected area".
NATIONAL_PARKS: Final = frozenset({"KPU", "KPM"})  # kansallispuisto (KPM: held by someone other than Metsähallitus)
WILDERNESS: Final = frozenset({"EMA"})  # erämaa-alue
# Strict nature reserve, mire, herb-rich forest, old-forest, other, Metsähallitus's own, seal reserve; private reserve.
RESERVES: Final = frozenset({"LPU", "SSA", "LHA", "VMA", "ESA", "MHA", "HYL", "YSA"})
GEO: Final = "{http://www.w3.org/2003/01/geo/wgs84_pos#}"
ID_SHAPE: Final = re.compile(r"[A-Za-z0-9_.]{1,120}")  # a GeoServer feature id, like PS.ProtectedSitesEramaaAlue.3
MAX_KM: Final = 200.0
MAX_LIMIT: Final = 25
MAX_AREAS: Final = 500  # 105 areas reach within 150 km of Rovaniemi
MAX_NAME: Final = 80
MAX_BODY: Final = 2_000_000  # the GeoRSS answer at 150 km around Rovaniemi is 0.4 MB (each item carries an HTML table)
EARTH_KM: Final = 6371.0088

# Ranking: nearest first by a rank distance. A national park or a wilderness area counts as a third as far as its centre
# is, a reserve under 100 ha (a grove, a small mire) as twice as far, any other area as far as it is; equal rank
# distances put the bigger area first. So Pyhä-Luosto national park, its centre 83 km out, comes before a 370 ha mire
# 30 km out, and a 24 ha grove 26 km out comes after a 9,000 ha mire 44 km out.
BIG_PULL: Final = 3.0
SMALL_HA: Final = 100
SMALL_PUSH: Final = 2.0


def clean(value: object, limit: int = MAX_NAME) -> str:
    """Text from the feed is untrusted: one line, printable characters only, at most `limit` of them."""
    if not isinstance(value, str):
        return ""
    return "".join(ch for ch in " ".join(value.split()) if ch.isprintable())[:limit].strip()


def kind_of(code: object) -> str:
    """What a type code (tyyppilyhenne) is, in the four words the answer uses."""
    code = code.strip().upper() if isinstance(code, str) else ""
    if code in NATIONAL_PARKS:
        return "national park"
    if code in WILDERNESS:
        return "wilderness area"
    if code in RESERVES:
        return "nature reserve"
    return "other protected area"


def number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return float(value)


def valid(lat: float | None, lng: float | None) -> tuple[float, float] | None:
    if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    return lat, lng


def point(lat: object, lng: object) -> tuple[float, float] | None:
    return valid(number(lat), number(lng))


def km_between(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance (haversine)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(min(1.0, h)))


def _points(ring: object) -> list[tuple[float, float]] | None:
    if not isinstance(ring, list):
        return None
    out: list[tuple[float, float]] = []
    for p in ring:
        x, y = (number(p[0]), number(p[1])) if isinstance(p, list) and len(p) >= 2 else (None, None)
        if x is None or y is None:
            return None
        out.append((x, y))
    return out


def _ring(ring: object) -> tuple[float, float, float] | None:
    """A ring's area (square degrees) and centroid (lng, lat) by the shoelace formula. The sums run from the first
    vertex, which keeps them exact for a 5 ha grove at 66 degrees north."""
    pts = _points(ring)
    if not pts or len(pts) < 3:
        return None
    ox, oy = pts[0]
    a = sx = sy = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1], strict=True):
        x0, y0, x1, y1 = x0 - ox, y0 - oy, x1 - ox, y1 - oy
        cross = x0 * y1 - x1 * y0
        a += cross
        sx += (x0 + x1) * cross
        sy += (y0 + y1) * cross
    if a == 0:
        return None
    return abs(a) / 2, ox + sx / (3 * a), oy + sy / (3 * a)


def centroid(geometry: object) -> tuple[float, float] | None:
    """The centre of a GeoJSON Point, Polygon or MultiPolygon (longitude first inside), as (lat, lng): the area-weighted
    centroid with holes taken out, on the longitude-latitude plane, the same way the server works out its own (checked
    to 1e-7 degree, about a centimetre, on real areas). None when the geometry is missing or unreadable."""
    if not isinstance(geometry, dict):
        return None
    kind, coords = geometry.get("type"), geometry.get("coordinates")
    if kind == "Point":
        p = _points([coords])
        return valid(p[0][1], p[0][0]) if p else None
    polygons = [coords] if kind == "Polygon" else coords if kind == "MultiPolygon" else None
    if not isinstance(polygons, list):
        return None
    total = sx = sy = 0.0
    for polygon in polygons:
        for i, ring in enumerate(polygon if isinstance(polygon, list) else []):
            part = _ring(ring)
            if part is None:
                continue
            weight = part[0] if i == 0 else -part[0]  # the first ring is the outline, the others are holes
            total += weight
            sx += weight * part[1]
            sy += weight * part[2]
    if total <= 0:
        return None
    return valid(sy / total, sx / total)


def _float(text: str | None) -> float | None:
    try:
        value = float(text or "")
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def centres_view(raw: object) -> dict[str, tuple[float, float]] | None:
    """Each area's centroid from the WMS GeoRSS answer (encoding latlong), feature id -> (lat, lng). None when the
    answer is not a GeoRSS feed."""
    if not isinstance(raw, bytes) or len(raw) > MAX_BODY or b"<!DOCTYPE" in raw or b"<!ENTITY" in raw:
        return None
    try:
        root = ET.fromstring(raw)  # noqa: S314 - no DOCTYPE or entity can reach it (checked above), the size is capped
    except ET.ParseError:
        return None
    if root.tag != "rss":
        return None
    out: dict[str, tuple[float, float]] = {}
    for item in root.iter("item"):
        fid = (item.findtext("title") or "").strip()
        centre = valid(_float(item.findtext(f"{GEO}lat")), _float(item.findtext(f"{GEO}long")))
        if centre and ID_SHAPE.fullmatch(fid):
            out[fid] = centre
    return out


def areas_view(raw: object, centres: Mapping[str, tuple[float, float]] | None = None) -> list[dict[str, Any]] | None:
    """The named areas in the WFS GeoJSON answer, each at its centroid: from the feature's own geometry when it has
    one, else from `centres` (the GeoRSS answer) by feature id. An area with no name or no centre is left out. None when
    the answer is not a feature collection."""
    features = raw.get("features") if isinstance(raw, dict) and raw.get("type") == "FeatureCollection" else None
    if not isinstance(features, list):
        return None
    out: list[dict[str, Any]] = []
    for f in features[:MAX_AREAS]:
        if not isinstance(f, dict):
            continue
        props = f.get("properties")
        props = props if isinstance(props, dict) else {}
        name = clean(props.get("nimi")) or clean(props.get("nimiruotsi"))
        fid = f.get("id")
        centre = centroid(f.get("geometry")) or (centres.get(fid) if centres and isinstance(fid, str) else None)
        if not name or centre is None:
            continue
        m2 = number(props.get("shape_area"))
        out.append(
            {
                "name": name,
                "kind": kind_of(props.get("tyyppilyhenne")),
                "lat": centre[0],
                "lng": centre[1],
                "hectares": round(m2 / 10_000) if m2 is not None and m2 > 0 else None,
            }
        )
    return out


def rank_km(area: Mapping[str, Any]) -> float:
    """The distance an area is ranked by (see the ranking note at the top)."""
    km = float(area["km"])
    if area["kind"] in ("national park", "wilderness area"):
        return km / BIG_PULL
    hectares = area.get("hectares")
    if isinstance(hectares, int) and hectares < SMALL_HA:
        return km * SMALL_PUSH
    return km


def nearest(areas: list[dict[str, Any]], lat: float, lng: float, limit: int = 8) -> list[dict[str, Any]]:
    """The areas measured from the point and ranked, one per name, at most `limit` (1 to MAX_LIMIT)."""
    placed = [
        {
            "name": a["name"],
            "kind": a["kind"],
            "lat": round(a["lat"], 4),
            "lng": round(a["lng"], 4),
            "km": round(km_between(lat, lng, a["lat"], a["lng"]), 1),
            "hectares": a["hectares"],
        }
        for a in areas
    ]
    group = {"national park": 0, "wilderness area": 1}  # what travellers ask for first, then the rest by reach
    placed.sort(key=lambda a: (group.get(a["kind"], 2), a["km"] if a["kind"] in group else rank_km(a), a["name"]))
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for a in placed:
        if a["name"] not in seen:
            seen.add(a["name"])
            out.append(a)
    return out[: max(1, min(limit, MAX_LIMIT))]


def reach(lat: float, lng: float, km: float) -> str:
    """The server-side filter, one per layer: the area's edge within `km` of the point. In this EWKT, SRID=4326 is
    longitude first (checked: the swapped order finds nothing around Rovaniemi); the distance is in metres."""
    return f"DWITHIN(geom,SRID=4326;POINT({lng:.4f} {lat:.4f}),{round(km * 1000)},meters)"


def areas_query(lat: float, lng: float, km: float) -> dict[str, str]:
    """WFS 2.0 GetFeature over both layers as GeoJSON, without geometry (propertyName leaves it out): 30 kB."""
    near = reach(lat, lng, km)
    return {
        "service": "WFS",
        "version": "2.0.0",
        "request": "GetFeature",
        "outputFormat": "application/json",
        "typeNames": "".join(f"({layer})" for layer in LAYERS),
        "propertyName": "".join(f"({FIELDS})" for _ in LAYERS),
        "cql_filter": ";".join(near for _ in LAYERS),
        "count": str(MAX_AREAS),
    }


def centres_query(lat: float, lng: float, km: float) -> dict[str, str]:
    """WMS 1.1.1 GetMap as GeoRSS, encoding latlong: one centroid per area, no geometry. The map box only has to hold
    the circle (DWITHIN does the cut); WMS 1.1.1 with EPSG:4326 takes the box longitude first."""
    dlat = km / 111.0 * 1.05
    dlng = km / (111.0 * max(0.02, math.cos(math.radians(min(89.0, abs(lat) + dlat))))) * 1.05
    box = (max(-180.0, lng - dlng), max(-90.0, lat - dlat), min(180.0, lng + dlng), min(90.0, lat + dlat))
    near = reach(lat, lng, km)
    return {
        "service": "WMS",
        "version": "1.1.1",
        "request": "GetMap",
        "layers": ",".join(LAYERS),
        "styles": "",
        "srs": "EPSG:4326",
        "bbox": ",".join(f"{v:.4f}" for v in box),
        "width": "256",
        "height": "256",
        "format": "application/rss+xml",
        "format_options": "encoding:latlong",
        "cql_filter": ";".join(near for _ in LAYERS),
        "maxFeatures": str(MAX_AREAS),
    }


def _json(raw: bytes) -> Any:
    try:
        return json.loads(raw)
    except (ValueError, RecursionError):
        return None


class Nature(Protocol):
    async def near(self, lat: float, lng: float, km: float = 150, limit: int = 8) -> dict[str, Any] | None: ...


class Syke:
    """Syke's protected-areas service over HTTP. One answer per point (to 0.01 degree) and distance, kept 24 hours."""

    def __init__(self, *, timeout: float = 15.0, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.timeout = timeout
        headers = {"accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[list[dict[str, Any]]] = Cache(seconds=24 * 3600, size=64)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def near(self, lat: float, lng: float, km: float = 150, limit: int = 8) -> dict[str, Any] | None:
        here, within = point(lat, lng), number(km)
        if here is None or within is None or within <= 0:
            return None
        within = min(within, MAX_KM)
        at = (round(here[0], 2), round(here[1], 2))
        key = f"{at[0]:.2f},{at[1]:.2f},{within:g}"
        found, areas = self._cache.get(key)
        if not found or areas is None:
            listed, centres = await asyncio.gather(
                self._get("areas", WFS_URL, areas_query(*at, within), _json),
                self._get("centres", WMS_URL, centres_query(*at, within), centres_view),
            )
            areas = areas_view(listed, centres) if centres is not None else None
            if areas is None:
                return None
            if areas:  # nothing is not kept: the next ask tries again
                self._cache.put(key, areas)
        count = limit if isinstance(limit, int) and not isinstance(limit, bool) else 8
        return {"areas": nearest(areas, here[0], here[1], count), "source": NATURE_SOURCE}

    async def _get[T](self, what: str, url: str, params: dict[str, str], view: Callable[[bytes], T | None]) -> T | None:
        started, outcome = time.monotonic(), "ok"
        out: T | None = None
        try:
            async with asyncio.timeout(self.timeout), self._client.stream("GET", url, params=params, timeout=self.timeout) as resp:
                if resp.status_code >= 400:
                    outcome = f"HTTP {resp.status_code}"
                    return None
                body = bytearray()
                async for chunk in resp.aiter_bytes():  # decoded bytes: the cap holds after gzip too
                    body += chunk
                    if len(body) > MAX_BODY:
                        outcome = "too big"
                        return None
            out = view(bytes(body))
            outcome = "ok" if out is not None else "unreadable"
        except (httpx.HTTPError, TimeoutError) as e:
            outcome = type(e).__name__
        finally:
            emit("live.call", {"service": "syke", "tool": what, "ms": round((time.monotonic() - started) * 1000), "outcome": outcome})
        return out


# Syke's answer around Rovaniemi on 4 December 2026, a few of its 105 areas, at the centroids the server gave.
SAMPLE_AREAS: Final[tuple[dict[str, Any], ...]] = (
    {"name": "Pyhä-Luoston kansallispuisto", "kind": "national park", "lat": 67.06935, "lng": 26.97763, "hectares": 14403},
    {"name": "Pallas-Yllästunturin kansallispuisto", "kind": "national park", "lat": 67.98142, "lng": 24.08784, "hectares": 102599},
    {"name": "Riisitunturin kansallispuisto", "kind": "national park", "lat": 66.22628, "lng": 28.48687, "hectares": 7644},
    {"name": "Syötteen kansallispuisto", "kind": "national park", "lat": 65.74945, "lng": 27.83417, "hectares": 30277},
    {"name": "Perämeren kansallispuisto", "kind": "national park", "lat": 65.62882, "lng": 24.3179, "hectares": 14888},
    {"name": "Sallan kansallispuisto", "kind": "national park", "lat": 66.7937, "lng": 28.92507, "hectares": 10050},
    {"name": "Pisavaaran luonnonpuisto", "kind": "nature reserve", "lat": 66.28229, "lng": 25.09128, "hectares": 4886},
    {"name": "Kakariaavan soidensuojelualue", "kind": "nature reserve", "lat": 66.25555, "lng": 25.99832, "hectares": 371},
    {"name": "Mustiaavan-Kaattasjärven soidensuojelualue", "kind": "nature reserve", "lat": 66.4812, "lng": 25.00212, "hectares": 3203},
    {"name": "Lamminaavan soidensuojelualue", "kind": "nature reserve", "lat": 66.59681, "lng": 26.48354, "hectares": 176},
    {"name": "Tuohilaen lehtojensuojelualue", "kind": "nature reserve", "lat": 66.41025, "lng": 25.19889, "hectares": 24},
)


class FakeNature:
    """Syke's real answer around Rovaniemi (trimmed), ranked from the point asked. An area counts when its centre is
    within 1.25 times `km`: the live service asks about the edge, and Pallas-Yllästunturi reaches 40 km nearer than its
    centre."""

    async def near(self, lat: float, lng: float, km: float = 150, limit: int = 8) -> dict[str, Any] | None:
        here = point(lat, lng)
        if here is None:
            return None
        within = [a for a in SAMPLE_AREAS if km_between(here[0], here[1], a["lat"], a["lng"]) <= 1.25 * km]
        return {"areas": nearest(within, here[0], here[1], limit), "source": NATURE_SOURCE}
