"""Rovaniemi's ground right now, from the Finnish Meteorological Institute's open data (CC BY 4.0, no key): the snow
depth at Rovaniemi airport (or at any town's own station), and how much the Earth's magnetic field is moving at the
nearest magnetometer (when it moves a lot, the aurora is out). Both come from FMI's WFS simple-feature stored queries,
read with the standard library's XML parser.
Rules: nothing about a person is sent. Fail-soft: a slow or broken feed is None, never an error, never a wait past
`timeout`. Every outside value is untrusted: only numbers, times and positions are read, each checked and clamped.
Answers are kept 5 minutes. One log line per outside call. FMI allows 600 requests in 5 minutes: this process sends
at most BUDGET in any 5 minutes, and past that a read is None without asking.
"""

import asyncio
import math
import re
import time
from collections import deque
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any, Final, Protocol
from xml.etree import ElementTree as ET

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit

LAT: Final = 66.5039
LNG: Final = 25.7294
WFS: Final = "https://opendata.fmi.fi/wfs"
FMI_SOURCE: Final = {"name": "Finnish Meteorological Institute", "url": "https://en.ilmatieteenlaitos.fi/open-data", "licence": "CC BY 4.0"}
MAX_BODY: Final = 2_000_000  # the magnetometer answer is about 0.6 MB decoded (15 kB gzipped)

# Snow: the automatic snow-depth sensor (snow_aws, cm, every 10 minutes). The airport first, Apukka when it is silent.
SNOW_PARAMETER: Final = "snow_aws"
SNOW_STATIONS: Final[tuple[dict[str, Any], ...]] = (
    {"fmisid": "137190", "name": "Rovaniemi airport", "lat": 66.57276, "lng": 25.84848},
    {"fmisid": "101933", "name": "Rovaniemi Apukka", "lat": 66.57944, "lng": 26.01094},
)

# Magnetometers within 300 km of Rovaniemi, nearest first (positions as FMI reports them; Sodankylä belongs to the
# University of Oulu and is not in FMI's open data). FMI's magnetometer query ignores place, fmisid and bbox and always
# answers every station, so the station is picked here from the positions.
MAGNETIC_PARAMETER: Final = "MAGNX_PT1M_AVG"  # 1-minute mean of the north (X) component, nT
MAGNETOMETERS: Final[tuple[dict[str, Any], ...]] = (
    {"code": "RAN", "name": "Ranua", "lat": 65.89567, "lng": 26.40917},
    {"code": "PEL", "name": "Pello", "lat": 66.90420, "lng": 24.07980},
    {"code": "MUO", "name": "Muonio", "lat": 68.02, "lng": 23.53},
    {"code": "OUJ", "name": "Oulujärvi", "lat": 64.51070, "lng": 27.22670},
    {"code": "IVA", "name": "Ivalo", "lat": 68.55900, "lng": 27.28900},
)
SAME_PLACE: Final = 0.1  # degrees: a position this close to a known station is that station
STALE: Final = timedelta(minutes=20)  # a magnetometer silent longer than this is skipped for the next one
MIN_POINTS: Final = 10  # values needed in the last hour to call it a range
SERIES: Final = 24  # 2 hours in 5-minute steps

# How much the field moved: the range (max minus min) of the north X component over the last 60 minutes, in nT.
# FMI's own aurora guidance (https://en.ilmatieteenlaitos.fi/auroras-and-space-weather) uses an "R-index" with a lower
# (aurora possible) and an upper (aurora very likely) threshold per station, but publishes no numbers for them. Its
# regional aurora forecast (https://space.fmi.fi/image/realtime/SSA/RAF_SSA/raf_information.php) gives thresholds for
# the hourly range of X only for other stations (OUJ 167 nT, MUO 303 nT, which bracket Rovaniemi). So this is our own
# plain rule, not FMI's: quiet below 50 nT, active from 50 to 150 nT, strong above 150 nT.
QUIET_BELOW: Final = 50.0
STRONG_ABOVE: Final = 150.0

BUDGET: Final = 500  # requests in any BUDGET_SECONDS, shared by every FMI read in this process (FMI's limit is 600)
BUDGET_SECONDS: Final = 300.0
_SENT: deque[float] = deque()  # when each FMI request of the last BUDGET_SECONDS was sent (monotonic)
FMISID: Final = re.compile(r"[0-9]{1,7}")

_BSWFS: Final = "{http://xml.fmi.fi/schema/wfs/2.0}"
_GML: Final = "{http://www.opengis.net/gml/3.2}"
_NUMBER: Final = re.compile(r"-?\d{1,6}(?:\.\d{1,6})?")
_TIME: Final = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z")
_PARAMETER: Final = re.compile(r"[A-Za-z0-9_]{1,40}")


def km(lat: float, lng: float) -> int:
    """Great-circle distance from Rovaniemi, in whole km."""
    p1, p2 = math.radians(LAT), math.radians(lat)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng - LNG) / 2) ** 2
    return round(2 * 6371.0088 * math.asin(math.sqrt(min(1.0, h))))


def iso(t: datetime) -> str:
    return t.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def rows(raw: object) -> list[tuple[float, float, datetime, str, float]]:
    """(lat, lng, time, parameter, value) from a WFS simple-feature answer. Anything not a plain finite number, a UTC
    time or a position on Earth is dropped (FMI writes "NaN" for a missing value). A body with a DOCTYPE or an entity
    is refused unread."""
    if isinstance(raw, str):
        raw = raw.encode()
    if not isinstance(raw, bytes) or len(raw) > MAX_BODY or b"<!DOCTYPE" in raw or b"<!ENTITY" in raw:
        return []
    try:
        root = ET.fromstring(raw)  # noqa: S314 - no DOCTYPE or entity can reach it (checked above), the size is capped
    except ET.ParseError:
        return []
    out: list[tuple[float, float, datetime, str, float]] = []
    for el in root.iter(f"{_BSWFS}BsWfsElement"):
        pos = (el.findtext(f".//{_GML}pos") or "").split()
        when = (el.findtext(f"{_BSWFS}Time") or "").strip()
        name = (el.findtext(f"{_BSWFS}ParameterName") or "").strip()
        value = (el.findtext(f"{_BSWFS}ParameterValue") or "").strip()
        if len(pos) != 2 or not all(_NUMBER.fullmatch(p) for p in pos) or not _NUMBER.fullmatch(value):
            continue
        if not _TIME.fullmatch(when) or not _PARAMETER.fullmatch(name):
            continue
        lat, lng = float(pos[0]), float(pos[1])
        if -90 <= lat <= 90 and -180 <= lng <= 180:
            out.append((lat, lng, datetime.fromisoformat(when), name, float(value)))
    return out


def _station(lat: float, lng: float, known: tuple[dict[str, Any], ...]) -> dict[str, Any] | None:
    return next((s for s in known if abs(s["lat"] - lat) <= SAME_PLACE and abs(s["lng"] - lng) <= SAME_PLACE), None)


def snow_view(raw: object) -> dict[str, Any] | None:
    """The newest snow depth from the first station in SNOW_STATIONS that has one."""
    newest: dict[str, tuple[datetime, float]] = {}
    for lat, lng, when, name, value in rows(raw):
        station = _station(lat, lng, SNOW_STATIONS)
        if station is None or name != SNOW_PARAMETER or not -1 <= value <= 500:  # FMI writes -1 for no snow cover
            continue
        if station["name"] not in newest or when > newest[station["name"]][0]:
            newest[station["name"]] = (when, value)
    for station in SNOW_STATIONS:
        if station["name"] in newest:
            when, value = newest[station["name"]]
            return {"cm": max(0, round(value)), "station": station["name"], "at": iso(when)}
    return None


def station_snow_view(raw: object, name: str) -> dict[str, Any] | None:
    """The newest snow depth in an answer for one station (FMI sends only that station's rows), under its name. None
    when it has none: a station without a snow sensor answers no snow_aws value."""
    got = [(when, value) for _, _, when, param, value in rows(raw) if param == SNOW_PARAMETER and -1 <= value <= 500]
    if not got:
        return None
    when, value = max(got)
    return {"cm": max(0, round(value)), "station": name, "at": iso(when)}


def spend(now: float | None = None) -> bool:
    """True when one more FMI request fits in the budget, and it is counted; False past BUDGET in any BUDGET_SECONDS."""
    at = time.monotonic() if now is None else now
    while _SENT and at - _SENT[0] >= BUDGET_SECONDS:
        _SENT.popleft()
    if len(_SENT) >= BUDGET:
        return False
    _SENT.append(at)
    return True


def level(change: float) -> str:
    """quiet below 50 nT, active from 50 to 150 nT, strong above 150 nT (see the note at QUIET_BELOW)."""
    return "quiet" if change < QUIET_BELOW else "strong" if change > STRONG_ABOVE else "active"


def magnetic_view(raw: object, now: datetime) -> dict[str, Any] | None:
    """The nearest magnetometer that is reporting: the range of X over the hour before its newest value, and X every
    5 minutes over the 2 hours before it, oldest first, for a sparkline."""
    points: dict[str, dict[datetime, float]] = {}
    for lat, lng, when, name, value in rows(raw):
        station = _station(lat, lng, MAGNETOMETERS)
        if station is None or name != MAGNETIC_PARAMETER or not -100_000 <= value <= 100_000 or when > now + timedelta(minutes=5):
            continue
        points.setdefault(station["code"], {})[when] = value
    for station in sorted(MAGNETOMETERS, key=lambda s: km(s["lat"], s["lng"])):
        got = sorted((points.get(station["code"]) or {}).items())
        if not got or now - got[-1][0] > STALE:
            continue
        newest = got[-1][0]
        hour = [v for t, v in got if t > newest - timedelta(minutes=60)]
        if len(hour) < MIN_POINTS:
            continue
        change = round(min(10_000.0, max(hour) - min(hour)), 1)
        series = [round(v, 1) for t, v in got if t > newest - timedelta(hours=2) and t.minute % 5 == 0][-SERIES:]
        return {
            "station": station["name"],
            "km": km(station["lat"], station["lng"]),
            "change": change,
            "level": level(change),
            "at": iso(newest),
            "series": series,
        }
    return None


def _minute(t: datetime) -> str:
    return iso(t.replace(second=0, microsecond=0))


def snow_query(now: datetime) -> dict[str, Any]:
    return {
        "service": "WFS",
        "version": "2.0.0",
        "request": "getFeature",
        "storedquery_id": "fmi::observations::weather::simple",
        "fmisid": [s["fmisid"] for s in SNOW_STATIONS],
        "parameters": SNOW_PARAMETER,
        "timestep": "10",
        "starttime": _minute(now - timedelta(hours=3)),
        "endtime": _minute(now),
    }


def station_snow_query(fmisid: str, now: datetime) -> dict[str, Any]:
    return {**snow_query(now), "fmisid": fmisid}


def magnetic_query(now: datetime) -> dict[str, Any]:
    return {
        "service": "WFS",
        "version": "2.0.0",
        "request": "getFeature",
        "storedquery_id": "fmi::observations::magnetometer::simple",
        "parameters": MAGNETIC_PARAMETER,
        "timestep": "1",
        "starttime": _minute(now - timedelta(hours=2)),
        "endtime": _minute(now),
    }


class Ground(Protocol):
    async def now(self) -> dict[str, Any] | None: ...

    async def snow(self, fmisid: str, name: str) -> dict[str, Any] | None: ...


class FmiGround:
    """The two FMI queries over HTTP, in parallel. One shared answer for 5 minutes; None when both fail. `snow` reads one
    station's snow depth, kept 5 minutes per station."""

    def __init__(self, *, timeout: float = 5.0, transport: httpx.AsyncBaseTransport | None = None, clock: Any = None) -> None:
        self.timeout = timeout
        self._clock = clock or (lambda: datetime.now(UTC))
        headers = {"accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[dict[str, Any]] = Cache(seconds=300, size=2)
        self._snow: Cache[dict[str, Any]] = Cache(seconds=300, size=32)

    async def snow(self, fmisid: str, name: str) -> dict[str, Any] | None:
        """The newest snow depth at one FMI station (fmisid), under `name`. None when it has no snow sensor or FMI is
        slow; a None is not kept, so the next ask tries again."""
        if not FMISID.fullmatch(fmisid):
            return None
        found, hit = self._snow.get(fmisid)
        if found and hit is not None:
            return hit
        out = await self._get("snow", station_snow_query(fmisid, self._clock()), lambda raw: station_snow_view(raw, name))
        if out is not None:
            self._snow.put(fmisid, out)
        return out

    async def aclose(self) -> None:
        await self._client.aclose()

    async def now(self) -> dict[str, Any] | None:
        found, hit = self._cache.get("now")
        if found and hit is not None:
            return hit
        at = self._clock()
        snow, magnetic = await asyncio.gather(
            self._get("snow", snow_query(at), snow_view),
            self._get("magnetometer", magnetic_query(at), lambda raw: magnetic_view(raw, at)),
        )
        if snow is None and magnetic is None:  # nothing is not kept: the next ask tries again
            return None
        out = {"snow": snow, "magnetic": magnetic, "source": FMI_SOURCE}
        self._cache.put("now", out)
        return out

    async def _get(self, what: str, params: dict[str, Any], view: Callable[[bytes], dict[str, Any] | None]) -> dict[str, Any] | None:
        started, outcome, out = time.monotonic(), "ok", None
        try:
            if not spend():
                outcome = "over budget"  # nothing is sent
                return None
            async with asyncio.timeout(self.timeout), self._client.stream("GET", WFS, params=params, timeout=self.timeout) as resp:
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
            outcome = "ok" if out else "unreadable"
        except (httpx.HTTPError, TimeoutError) as e:
            outcome = type(e).__name__
        finally:
            emit("live.call", {"service": "fmi", "tool": what, "ms": round((time.monotonic() - started) * 1000), "outcome": outcome})
        return out


class FakeGround:
    """FMI's real answer on 4 December 2026: 18 cm of snow at Rovaniemi airport, a quiet field at Ranua, and the snow
    at Kittilä Pakatti (Levi) and Saariselkä that afternoon. Any other station has none here."""

    SNOW: Final = {"137190": (18, "2026-12-04T11:40:00Z"), "101990": (17, "2026-12-04T14:30:00Z"), "102005": (27, "2026-12-04T14:30:00Z")}

    async def snow(self, fmisid: str, name: str) -> dict[str, Any] | None:
        got = self.SNOW.get(fmisid)
        return {"cm": got[0], "station": name, "at": got[1]} if got else None

    async def now(self) -> dict[str, Any] | None:
        series = [-77.4, -78.4, -86.3, -84.0, -74.6, -85.9, -90.1, -84.3, -89.7, -84.8, -86.8, -82.4]
        series += [-91.5, -81.1, -91.3, -84.6, -94.1, -89.7, -89.5, -87.9, -84.8, -86.4, -84.2, -81.2]
        return {
            "snow": {"cm": 18, "station": "Rovaniemi airport", "at": "2026-12-04T11:40:00Z"},
            "magnetic": {
                "station": "Ranua",
                "km": 74,
                "change": 20.5,
                "level": "quiet",
                "at": "2026-12-04T11:45:00Z",
                "series": series,
            },
            "source": FMI_SOURCE,
        }
