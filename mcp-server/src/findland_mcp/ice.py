"""The latest measured lake and river ice thickness near a point, from the Finnish Environment Institute's open hydrology
API (Hydrologiarajapinta, OData v3). CC BY 4.0, no key: licence read on 4 Dec 2026 in the national catalogue record
(ICE_SOURCE["url"], "Creative Commons Attribution 4.0", publisher Syke). Credit: "Source: Finnish Environment Institute
(Syke)".
What it is: observers drill the ice at one spot on a lake or river about once a week in season and Syke publishes each
reading. Every row is one value with a flag saying what was measured. Flag 41 is the total ice thickness, bottom to top,
in cm, the only one used here. Flag 43 says "ice in sight but too weak to measure" and is stored as 0; it is kept as
0 cm, so a newer weak-ice note is never hidden behind an older, thicker reading. Every other flag is a part (snow on the
ice 37, slush 112, clear ice 113, water layers 114, ...): the snow depth is what read as "Kilpisjärvi 4 cm" on 30 Nov
2026, when the ice there was 17 cm.
This module gives facts only, each with its station and date, and always the SAFETY line. It never says ice is safe.
One small request: the readings of the last WINDOW_DAYS days, flags 41 and 43 only, at stations whose ETRS-TM35FIN
coordinates fall in a box around the point, newest first, with each station's name and coordinates. The box and the
date are cut by the server; the exact distance is worked out here after converting the station to WGS84.
Rules: nothing about a person is sent, only the box. Fail-soft: a slow, broken or too big answer gives None, never an
error, never a wait past `timeout`. Every outside value is untrusted: names are cleaned and cut, numbers checked.
Answers are kept 6 hours per point rounded to 0.01 degree. One log line per outside call, with no place in it.
"""

import asyncio
import json
import math
import re
import time
from collections.abc import Mapping
from datetime import date, datetime, timedelta
from typing import Any, Final, Protocol

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit
from findland_mcp.nature import clean, km_between, number, point
from findland_mcp.rank import HELSINKI

ICE_URL: Final = "https://rajapinnat.ymparisto.fi/api/Hydrologiarajapinta/1.1/odata/Jaanpaksuus"
ICE_SOURCE: Final = {
    "name": "Finnish Environment Institute (SYKE)",
    "url": "https://avoindata.suomi.fi/data/en_GB/dataset/hydrologiarajapinta",
    "licence": "CC BY 4.0",
}
SAFETY: Final[str] = (
    "Ice is measured at one spot on one day. It is never a promise that ice is safe to walk or drive on. Follow local guidance."
)
TOTAL: Final = 41  # Lippu "Jäänpaksuus": total ice thickness, bottom to top (cm)
WEAK: Final = 43  # Lippu "Heikko jää": ice in sight but too weak to measure (stored as 0)
WINDOW_DAYS: Final = 45
SELECT: Final = "Aika,Arvo,Lippu_Id,Paikka/Paikka_Id,Paikka/Nimi,Paikka/JarviNimi,Paikka/KoordErTmPohj,Paikka/KoordErTmIta"
MAX_ROWS: Final = 500  # the server's page size; newest first, so a cut drops only old readings
MAX_BODY: Final = 1_000_000  # 500 rows with their stations are about 150 kB
MAX_KM: Final = 400.0
MAX_LIMIT: Final = 25
MAX_NAME: Final = 60
MAX_CM: Final = 300
# Syke measures in Finland only. A point outside this box has no station near it and gets an empty answer, no call.
REGION: Final = (58.0, 72.0, 15.0, 35.0)  # south, north, west, east
WATER_LEVEL_TAG: Final = re.compile(r"\s*\(N\d+[^)]*\)\s*x?\d*\s*$")  # "Oulujärvi (N43 122.20)x3" -> "Oulujärvi"
DAY: Final = re.compile(r"(\d{4}-\d{2}-\d{2})(T[0-9:.]*)?")

# ETRS-TM35FIN (EPSG:3067): transverse Mercator on the GRS80 ellipsoid, central meridian 27° E, scale 0.9996, false
# easting 500 km. Krüger's series to n⁴, as in the Finnish public-sector standard JHS 154: within a millimetre of PROJ in
# Finland. ETRS89 and WGS84 differ by under a metre here, which is ignored.
_AXIS: Final = 6378137.0
_FLAT: Final = 1 / 298.257222101
_K0: Final = 0.9996
_LNG0: Final = math.radians(27.0)
_FALSE_EAST: Final = 500_000.0
_N: Final = _FLAT / (2 - _FLAT)
_ECC: Final = math.sqrt(_FLAT * (2 - _FLAT))
_RADIUS: Final = _AXIS / (1 + _N) * (1 + _N**2 / 4 + _N**4 / 64) * _K0
_FORWARD: Final = (
    _N / 2 - 2 * _N**2 / 3 + 5 * _N**3 / 16 + 41 * _N**4 / 180,
    13 * _N**2 / 48 - 3 * _N**3 / 5 + 557 * _N**4 / 1440,
    61 * _N**3 / 240 - 103 * _N**4 / 140,
    49561 * _N**4 / 161280,
)
_INVERSE: Final = (
    _N / 2 - 2 * _N**2 / 3 + 37 * _N**3 / 96 - _N**4 / 360,
    _N**2 / 48 + _N**3 / 15 - 437 * _N**4 / 1440,
    17 * _N**3 / 480 - 37 * _N**4 / 840,
    4397 * _N**4 / 161280,
)
# Station coordinates outside this box are not Finnish TM35 coordinates and are dropped (it also keeps the maths in range).
TM35_NORTH: Final = (6_400_000, 7_900_000)
TM35_EAST: Final = (0, 1_000_000)


def to_tm35(lat: float, lng: float) -> tuple[float, float]:
    """WGS84 degrees to ETRS-TM35FIN (north, east) in metres. For points inside REGION."""
    phi, dl = math.radians(lat), math.radians(lng) - _LNG0
    q = math.asinh(math.tan(phi)) - _ECC * math.atanh(_ECC * math.sin(phi))
    beta = math.atan(math.sinh(q))
    eta1 = math.atanh(math.cos(beta) * math.sin(dl))
    xi1 = math.asin(math.sin(beta) * math.cosh(eta1))
    xi = xi1 + sum(h * math.sin(2 * j * xi1) * math.cosh(2 * j * eta1) for j, h in enumerate(_FORWARD, 1))
    eta = eta1 + sum(h * math.cos(2 * j * xi1) * math.sinh(2 * j * eta1) for j, h in enumerate(_FORWARD, 1))
    return _RADIUS * xi, _RADIUS * eta + _FALSE_EAST


def from_tm35(north: float, east: float) -> tuple[float, float]:
    """ETRS-TM35FIN (north, east) in metres to WGS84 (lat, lng) in degrees. For coordinates inside TM35_NORTH/TM35_EAST."""
    xi, eta = north / _RADIUS, (east - _FALSE_EAST) / _RADIUS
    xi1 = xi - sum(h * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, h in enumerate(_INVERSE, 1))
    eta1 = eta - sum(h * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, h in enumerate(_INVERSE, 1))
    beta = math.asin(math.sin(xi1) / math.cosh(eta1))
    lng = _LNG0 + math.asin(math.tanh(eta1) / math.cos(beta))
    q = math.asinh(math.tan(beta))
    q1 = q
    for _ in range(10):  # converges to 1e-15 in four or five steps
        q1 = q + _ECC * math.atanh(_ECC * math.tanh(q1))
    return math.degrees(math.atan(math.sinh(q1))), math.degrees(lng)


def today() -> date:
    """The date in Finland, which is the date the readings carry."""
    return datetime.now(HELSINKI).date()


def since(day: date) -> date:
    """The first day of the window that ends on `day`."""
    return day - timedelta(days=WINDOW_DAYS)


def _whole(value: object) -> int | None:
    n = number(value)
    return int(n) if n is not None and n == int(n) else None


def _day(value: object) -> date | None:
    match = DAY.fullmatch(value.strip()) if isinstance(value, str) else None
    if match is None:
        return None
    try:
        return date.fromisoformat(match.group(1))
    except ValueError:
        return None


def _place(raw: object) -> tuple[float, float] | None:
    north, east = (_whole(raw.get("KoordErTmPohj")), _whole(raw.get("KoordErTmIta"))) if isinstance(raw, Mapping) else (None, None)
    if north is None or east is None:
        return None
    if not (TM35_NORTH[0] <= north <= TM35_NORTH[1] and TM35_EAST[0] <= east <= TM35_EAST[1]):
        return None
    return point(*from_tm35(north, east))


def _reading(row: object, first: date, last: date) -> tuple[int, dict[str, Any]] | None:
    """One row as (station id, station with its reading), or None when anything in it is off."""
    if not isinstance(row, Mapping):
        return None
    flag, day, station = _whole(row.get("Lippu_Id")), _day(row.get("Aika")), row.get("Paikka")
    if flag not in (TOTAL, WEAK) or day is None or not first <= day <= last or not isinstance(station, Mapping):
        return None
    cm = 0 if flag == WEAK else _whole(row.get("Arvo"))
    sid, name, at = _whole(station.get("Paikka_Id")), clean(station.get("Nimi"), MAX_NAME), _place(station)
    if cm is None or not 0 <= cm <= MAX_CM or sid is None or not name or at is None:
        return None
    water = clean(WATER_LEVEL_TAG.sub("", clean(station.get("JarviNimi"), 200)), MAX_NAME)  # cut before the regex runs
    return sid, {"name": name, "water": water or None, "lat": at[0], "lng": at[1], "cm": cm, "date": day.isoformat()}


def stations_view(raw: object, on: date) -> list[dict[str, Any]] | None:
    """Each station's latest reading in the OData answer, if it is from the WINDOW_DAYS days up to `on` (never later). Of
    two readings on one day the thinner is kept. None when the answer is not an OData list."""
    rows = raw.get("value") if isinstance(raw, Mapping) else None
    if not isinstance(rows, list):
        return None
    first = since(on)
    latest: dict[int, dict[str, Any]] = {}
    for row in rows[:MAX_ROWS]:
        found = _reading(row, first, on)
        if found is None:
            continue
        sid, station = found
        held = latest.get(sid)
        if held is None or (station["date"], -station["cm"]) > (held["date"], -held["cm"]):
            latest[sid] = station
    return list(latest.values())


def nearest(stations: list[dict[str, Any]], lat: float, lng: float, km: float = 150, limit: int = 6) -> list[dict[str, Any]]:
    """The stations within `km` of the point, nearest first, at most `limit` (1 to MAX_LIMIT)."""
    placed = [
        {
            "name": s["name"],
            "water": s["water"],
            "lat": round(s["lat"], 4),
            "lng": round(s["lng"], 4),
            "km": round(km_between(lat, lng, s["lat"], s["lng"]), 1),
            "cm": s["cm"],
            "date": s["date"],
        }
        for s in stations
    ]
    inside = sorted((s for s in placed if s["km"] <= km), key=lambda s: (s["km"], s["name"]))
    return inside[: max(1, min(limit, MAX_LIMIT))]


def ice_query(lat: float, lng: float, km: float, first: date) -> dict[str, str]:
    """OData query: readings from `first` on, flags 41 and 43, at stations in a TM35 box that holds the circle. The grid
    scale is under 1.0005 in Finland; the box is 2 % and 1 km wider, for that and for the point rounded for the cache."""
    north, east = to_tm35(lat, lng)
    reach = km * 1000 * 1.02 + 1000
    box = (math.floor(north - reach), math.ceil(north + reach), math.floor(east - reach), math.ceil(east + reach))
    where = (
        f"Aika ge datetime'{first.isoformat()}T00:00:00' and (Lippu_Id eq {TOTAL} or Lippu_Id eq {WEAK})"
        f" and Paikka/KoordErTmPohj ge {box[0]} and Paikka/KoordErTmPohj le {box[1]}"
        f" and Paikka/KoordErTmIta ge {box[2]} and Paikka/KoordErTmIta le {box[3]}"
    )
    return {"$filter": where, "$expand": "Paikka", "$select": SELECT, "$orderby": "Aika desc", "$top": str(MAX_ROWS)}


def in_region(lat: float, lng: float) -> bool:
    south, north, west, east = REGION
    return south <= lat <= north and west <= lng <= east


def _json(raw: bytes) -> Any:
    try:
        return json.loads(raw)
    except (ValueError, RecursionError):
        return None


def _answer(stations: list[dict[str, Any]]) -> dict[str, Any]:
    return {"stations": stations, "safety": SAFETY, "source": ICE_SOURCE}


class Ice(Protocol):
    async def near(self, lat: float, lng: float, km: float = 150, limit: int = 6) -> dict[str, Any] | None: ...


class SykeIce:
    """Syke's hydrology API over HTTP. One answer per point (to 0.01 degree) and distance, kept 6 hours."""

    def __init__(self, *, timeout: float = 10.0, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.timeout = timeout
        headers = {"accept": "application/json", "accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[list[dict[str, Any]]] = Cache(seconds=6 * 3600, size=128)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def near(self, lat: float, lng: float, km: float = 150, limit: int = 6) -> dict[str, Any] | None:
        here, within = point(lat, lng), number(km)
        if here is None or within is None or within <= 0:
            return None
        within = min(within, MAX_KM)
        count = limit if isinstance(limit, int) and not isinstance(limit, bool) else 6
        if not in_region(*here):
            return _answer([])
        day = today()
        at = (round(here[0], 2), round(here[1], 2))
        key = f"{at[0]:.2f},{at[1]:.2f},{within:g}"
        found, stations = self._cache.get(key)
        if not found or stations is None:
            stations = stations_view(await self._get(ice_query(*at, within, since(day))), day)
            if stations is None:
                return None
            if stations:  # nothing is not kept: the next ask tries again
                self._cache.put(key, stations)
        fresh = [s for s in stations if s["date"] >= since(day).isoformat()]  # a kept answer can age past the window
        return _answer(nearest(fresh, here[0], here[1], within, count))

    async def _get(self, params: dict[str, str]) -> Any:
        started, outcome = time.monotonic(), "ok"
        out: Any = None
        try:
            async with asyncio.timeout(self.timeout), self._client.stream("GET", ICE_URL, params=params, timeout=self.timeout) as resp:
                if resp.status_code >= 400:
                    outcome = f"HTTP {resp.status_code}"
                    return None
                body = bytearray()
                async for chunk in resp.aiter_bytes():  # decoded bytes: the cap holds after gzip too
                    body += chunk
                    if len(body) > MAX_BODY:
                        outcome = "too big"
                        return None
            out = _json(bytes(body))
            outcome = "ok" if isinstance(out, dict) and isinstance(out.get("value"), list) else "unreadable"
        except (httpx.HTTPError, TimeoutError) as e:
            outcome = type(e).__name__
        finally:
            emit("live.call", {"service": "syke", "tool": "ice", "ms": round((time.monotonic() - started) * 1000), "outcome": outcome})
        return out


# Syke's latest total-thickness reading at each station reporting in and near Lapland on 4 December 2026.
SAMPLE_STATIONS: Final[tuple[dict[str, Any], ...]] = (
    {"name": "Tornionjoki, Pello", "water": None, "lat": 66.7821, "lng": 23.9632, "cm": 20, "date": "2026-11-30"},
    {"name": "Unari, Sodankylä", "water": "Unari", "lat": 67.1377, "lng": 25.7433, "cm": 17, "date": "2026-11-28"},
    {"name": "Oijärvi", "water": "Oijärvi", "lat": 65.618, "lng": 25.925, "cm": 22, "date": "2026-11-30"},
    {"name": "Muojärvi, Kuusamo", "water": "Muojärvi-Kirpistö", "lat": 65.9244, "lng": 29.5463, "cm": 18, "date": "2026-11-29"},
    {"name": "Lokka", "water": "Lokan tekojärvi", "lat": 67.8246, "lng": 27.7186, "cm": 11, "date": "2026-11-30"},
    {"name": "Ounasjärvi, Enontekiö", "water": "Ounasjärvi", "lat": 68.3938, "lng": 23.6819, "cm": 17, "date": "2026-11-30"},
    {"name": "Kilpisjärvi", "water": "Kilpisjärvi - Alajärvi", "lat": 69.0511, "lng": 20.7832, "cm": 17, "date": "2026-11-30"},
    {"name": "Kevojärvi, Utsjoki", "water": "Kevojärvi", "lat": 69.7597, "lng": 27.0112, "cm": 24, "date": "2026-11-30"},
)


class FakeIce:
    """Syke's real readings of 30 Nov 2026 (trimmed), measured from the point asked. Fixed data: it does not age."""

    async def near(self, lat: float, lng: float, km: float = 150, limit: int = 6) -> dict[str, Any] | None:
        here = point(lat, lng)
        if here is None:
            return None
        return _answer(nearest(list(SAMPLE_STATIONS), here[0], here[1], km, limit))
