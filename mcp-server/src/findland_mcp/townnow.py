"""Rovaniemi right now, from Fintraffic's open Digitraffic data (CC BY 4.0): the next long-distance trains into
Rovaniemi station with their live delay, the road camera on road 4 at Santa Claus Village, and the road weather
station beside it (air and road temperature, wind). Daylight is worked out here from the sun's position.
Rules: nothing about a person is sent. Fail-soft: a slow or broken feed is left out and named in `missing`, never an
error, never a wait past `timeout`. Answers are kept 60 seconds. One log line per outside call.
"""

import asyncio
import math
import re
import time
from collections.abc import Mapping
from datetime import UTC, date, datetime, timedelta
from typing import Any, Final, Protocol

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit
from findland_mcp.rank import HELSINKI
from findland_mcp.towns import Town

LAT: Final = 66.5039
LNG: Final = 25.7294
PLACE: Final = {"name": "Rovaniemi", "lat": LAT, "lng": LNG}
TRAINS_URL: Final = (
    "https://rata.digitraffic.fi/api/v1/live-trains/station/ROI?arrived_trains=0&arriving_trains=4&departed_trains=0"
    "&departing_trains=0&include_nonstopping=false&train_categories=Long-distance"
)
CAMERA: Final = {"id": "C14568", "preset": "C1456801", "name": "Road 4 at Santa Claus Village, looking north"}
CAMERA_DATA: Final = f"https://tie.digitraffic.fi/api/weathercam/v1/stations/{CAMERA['id']}/data"
CAMERA_IMAGE: Final = f"https://weathercam.digitraffic.fi/{CAMERA['preset']}.jpg"
CAMERA_HISTORY: Final = f"https://tie.digitraffic.fi/api/weathercam/v1/stations/{CAMERA['id']}/history"
FRAMES: Final = 18  # a time-lapse of the last 3 hours: every picture (the camera takes one every 10 minutes)
ROAD_WEATHER: Final = "https://tie.digitraffic.fi/api/weather/v1/stations/14068/data"
SOURCE: Final = {"name": "Fintraffic Digitraffic", "url": "https://www.digitraffic.fi/en/", "licence": "CC BY 4.0"}
# Where a train starts, for the line "from Helsinki". Other stations show their code.
STATIONS: Final = {"HKI": "Helsinki", "PSL": "Pasila", "TPE": "Tampere", "TKU": "Turku", "OL": "Oulu", "KEM": "Kemi", "KOK": "Kokkola"}
MAX_BODY: Final = 2_000_000
# Fintraffic's train types as a traveller says them: "PYO 269" is "Night train 269". Any other type is "Train 35".
TRAIN_KINDS: Final = {"PYO": "Night train", "P": "Night train", "IC": "InterCity", "S": "Pendolino", "H": "Train"}


def train_label(kind: object, number: object) -> str:
    return f"{TRAIN_KINDS.get(str(kind or '').strip(), 'Train')} {str(number or '').strip()}".strip()


def daylight(day: date, lat: float = LAT, lng: float = LNG) -> dict[str, Any]:
    """Sunrise and sunset in Finnish time (NOAA's sunrise equation, the sun's upper edge with refraction). None for
    both when the sun stays down all day (polar night) or up all day."""
    n = day.timetuple().tm_yday
    g = 2 * math.pi / 365 * (n - 1)
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    decl = (
        0.006918
        - 0.399912 * math.cos(g)
        + 0.070257 * math.sin(g)
        - 0.006758 * math.cos(2 * g)
        + 0.000907 * math.sin(2 * g)
        - 0.002697 * math.cos(3 * g)
        + 0.00148 * math.sin(3 * g)
    )
    phi = math.radians(lat)
    cos_h = (math.cos(math.radians(90.833)) - math.sin(phi) * math.sin(decl)) / (math.cos(phi) * math.cos(decl))
    noon = 720 - 4 * lng - eqt  # minutes after midnight UTC
    midnight = datetime(day.year, day.month, day.day, tzinfo=UTC)
    if cos_h > 1 or cos_h < -1:
        return {"sunrise": None, "sunset": None, "minutes": 0 if cos_h > 1 else 1440}
    h = math.degrees(math.acos(cos_h)) * 4
    rise = (midnight + timedelta(minutes=noon - h)).astimezone(HELSINKI)
    sets = (midnight + timedelta(minutes=noon + h)).astimezone(HELSINKI)
    return {"sunrise": rise.strftime("%H:%M"), "sunset": sets.strftime("%H:%M"), "minutes": round(2 * h)}


def clock(iso: object) -> str | None:
    try:
        return datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(HELSINKI).strftime("%H:%M")
    except ValueError:
        return None


def trains_view(raw: object, code: str = "ROI") -> list[dict[str, Any]]:
    """The next arrivals into a station (Rovaniemi by default), soonest first: train, where it started, when, how late."""
    out: list[dict[str, Any]] = []
    for t in raw if isinstance(raw, list) else []:
        if not isinstance(t, dict) or t.get("cancelled"):
            continue
        rows = [r for r in t.get("timeTableRows") or [] if isinstance(r, dict)]
        here = next((r for r in rows if r.get("stationShortCode") == code and r.get("type") == "ARRIVAL"), None)
        if not here or here.get("actualTime"):
            continue
        start = str(rows[0].get("stationShortCode") or "") if rows else ""
        late = here.get("differenceInMinutes")
        out.append(
            {
                "train": train_label(t.get("trainType"), t.get("trainNumber")),
                "from": STATIONS.get(start, start) or None,
                "at": clock(here.get("scheduledTime")),
                "expected": clock(here.get("liveEstimateTime") or here.get("scheduledTime")),
                "late_minutes": late if isinstance(late, int) else 0,
                "on": local_day(here.get("liveEstimateTime") or here.get("scheduledTime")),
                "_sort": str(here.get("liveEstimateTime") or here.get("scheduledTime") or ""),
            }
        )
    out.sort(key=lambda x: x.pop("_sort"))
    return out[:4]


def local_day(iso: object) -> str | None:
    try:
        return datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(HELSINKI).date().isoformat()
    except ValueError:
        return None


def road_view(raw: object) -> dict[str, Any] | None:
    sensors = {s.get("name"): s for s in (raw.get("sensorValues") or []) if isinstance(s, dict)} if isinstance(raw, dict) else {}
    air, road, wind = (sensors.get(k, {}).get("value") for k in ("ILMA", "TIE_1", "KESKITUULI"))
    if not isinstance(air, (int, float)):
        return None
    return {
        "air_c": round(float(air), 1),
        "road_c": round(float(road), 1) if isinstance(road, (int, float)) else None,
        "wind_ms": round(float(wind), 1) if isinstance(wind, (int, float)) else None,
        "at": clock(sensors["ILMA"].get("measuredTime")),
    }


def camera_view(raw: object, camera: Mapping[str, Any] = CAMERA) -> dict[str, Any] | None:
    presets = raw.get("presets") if isinstance(raw, dict) else None
    shot = next((p for p in presets or [] if isinstance(p, dict) and p.get("id") == camera["preset"]), None)
    if not shot:
        return None
    taken = str(shot.get("measuredTime") or "")
    stamp = "".join(ch for ch in taken if ch.isdigit())[:12]
    return {"name": camera["name"], "image": f"{image_of(camera)}?t={stamp}", "at": clock(taken)}


def image_of(camera: Mapping[str, Any]) -> str:
    return f"https://weathercam.digitraffic.fi/{camera['preset']}.jpg"


def timelapse_view(raw: object, frames: int = FRAMES, camera: Mapping[str, Any] = CAMERA) -> list[dict[str, str]]:
    """The camera's own pictures of the last hours, oldest first, as a low-frame time-lapse the card plays itself.
    Fintraffic keeps one every 10 minutes for 24 hours (CC BY 4.0); the oldest one is skipped, it may be expiring."""
    presets = raw.get("presets") if isinstance(raw, dict) else None
    shot = next((p for p in presets or [] if isinstance(p, dict) and p.get("id") == camera["preset"]), None)
    history = shot.get("history") if isinstance(shot, dict) else None
    if not isinstance(history, list):
        return []
    pattern = re.compile(rf"^{re.escape(image_of(camera))}\?versionId=[A-Za-z0-9._-]{{8,80}}$")
    kept = [h for h in history[1:] if isinstance(h, dict) and pattern.match(str(h.get("imageUrl") or ""))]
    picked = kept[-frames:]  # the newest ones, oldest first
    return [{"image": str(h["imageUrl"]), "at": clock(h.get("lastModified")) or ""} for h in picked]


class Live(Protocol):
    async def now(self, town: Town | None = None) -> dict[str, Any]: ...


def spot_of(town: Town | None) -> dict[str, Any]:
    """What the live feeds read for a town: its place, the nearest long-distance station, its road camera and road
    weather station, and the owner's own live stream. No town: Rovaniemi, as before."""
    if town is None or town.key == "rovaniemi":
        return {
            "key": "rovaniemi",
            "place": PLACE,
            "station": {"code": "ROI", "name": "Rovaniemi"},
            "camera": CAMERA,
            "road": 14068,
            "live": LIVE_TOWN,
        }
    camera = None
    if town.camera and re.fullmatch(r"C\d{7}", str(town.camera.get("preset") or "")):
        preset = str(town.camera["preset"])
        camera = {"id": preset[:-2], "preset": preset, "name": str(town.camera.get("name") or town.name)}
    station = town.station if town.station and re.fullmatch(r"[A-Z]{2,4}", str(town.station.get("code") or "")) else None
    return {
        "key": town.key,
        "place": {"name": town.name, "lat": town.lat, "lng": town.lng},
        "station": {"code": station["code"], "name": str(station.get("name") or station["code"])} if station else None,
        "camera": camera,
        "road": town.road_weather if isinstance(town.road_weather, int) else None,
        "live": town.live,
    }


def trains_url(code: str) -> str:
    return TRAINS_URL.replace("/station/ROI?", f"/station/{code}?")


class Digitraffic:
    """The live feeds over HTTP. One shared answer for 60 seconds."""

    def __init__(self, *, timeout: float = 4.0, transport: httpx.AsyncBaseTransport | None = None, clock: Any = None) -> None:
        self.timeout = timeout
        self._clock = clock or (lambda: datetime.now(UTC))
        headers = {"accept-encoding": "gzip", "digitraffic-user": "FindLand/mcp", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[dict[str, Any]] = Cache(seconds=60, size=32)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def now(self, town: Town | None = None) -> dict[str, Any]:
        spot = spot_of(town)
        found, hit = self._cache.get(spot["key"])
        if found and hit is not None:
            return hit
        station, cam = spot["station"], spot["camera"]
        base = "https://tie.digitraffic.fi/api/weathercam/v1/stations"
        trains, camera, road, history = await asyncio.gather(
            self._get("trains", trains_url(station["code"])) if station else _nothing(),
            self._get("camera", f"{base}/{cam['id']}/data") if cam else _nothing(),
            self._get("road_weather", f"https://tie.digitraffic.fi/api/weather/v1/stations/{spot['road']}/data")
            if spot["road"]
            else _nothing(),
            self._get("camera_history", f"{base}/{cam['id']}/history") if cam else _nothing(),
        )
        out = assemble(
            self._clock(),
            trains_view(trains, station["code"]) if trains is not None and station else None,
            camera_view(camera, cam) if cam else None,
            road_view(road),
            timelapse_view(history, camera=cam) if cam else [],
            spot=spot,
        )
        if len(out["missing"]) < 3:  # a minute of nothing is not kept: the next ask tries again
            self._cache.put(spot["key"], out)
        return out

    async def _get(self, what: str, url: str) -> Any:
        started, outcome = time.monotonic(), "ok"
        try:
            async with asyncio.timeout(self.timeout):
                resp = await self._client.get(url, timeout=self.timeout)
            if resp.status_code >= 400:
                outcome = f"HTTP {resp.status_code}"
                return None
            return resp.json() if len(resp.content) <= MAX_BODY else None
        except (httpx.HTTPError, TimeoutError, ValueError) as e:
            outcome = type(e).__name__
            return None
        finally:
            emit(
                "live.call", {"service": "digitraffic", "tool": what, "ms": round((time.monotonic() - started) * 1000), "outcome": outcome}
            )


async def _nothing() -> None:
    return None


def assemble(
    now: datetime,
    trains: list[dict[str, Any]] | None,
    camera: dict[str, Any] | None,
    road: dict[str, Any] | None,
    timelapse: list[dict[str, str]] | None = None,
    spot: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    spot = spot or spot_of(None)
    place = spot["place"]
    local = now.astimezone(HELSINKI)
    light = daylight(local.date(), place["lat"], place["lng"])
    today = local.date()
    for t in trains or []:  # a night train that comes in tomorrow morning says so
        on = t.pop("on", None)
        if on and on != today.isoformat():
            t["day"] = "tomorrow" if on == (today + timedelta(days=1)).isoformat() else date.fromisoformat(on).strftime("%A")
    missing = [name for name, v in (("trains", trains), ("camera", camera), ("road weather", road)) if v is None]
    d: dict[str, Any] = {
        "place": place["name"],
        "lat": place["lat"],
        "lng": place["lng"],
        "station": (spot.get("station") or {}).get("name"),
        "local_time": local.strftime("%H:%M"),
        "day": f"{local.strftime('%A')} {local.day} {local.strftime('%B')}",
        "daylight": light,
        "trains": trains or [],
        "camera": camera,
        "road": road,
        "live": spot.get("live"),
        "timelapse": timelapse or [],
        "missing": missing,
        "source": SOURCE,
    }
    d["summary"] = sentence(d)
    return d


def sentence(d: dict[str, Any]) -> str:
    parts = [f"{d['place']}, {d['local_time']}"]
    road = d.get("road")
    if road:
        parts.append(f"{road['air_c']:g} °C")
    light = d["daylight"]
    if light.get("sunrise"):
        h, m = divmod(light["minutes"], 60)
        parts.append(f"daylight {light['sunrise']} to {light['sunset']} ({h} h {m} min)")
    elif light.get("minutes") == 0:
        parts.append("the sun does not rise today")
    first = (d.get("trains") or [None])[0]
    if first:
        late = f", {first['late_minutes']} min late" if first["late_minutes"] > 0 else ", on time"
        into = f"into {d['station']}" if d.get("station") and d["station"] != d["place"] else "in"
        day = f"{first['day']} " if first.get("day") else ""
        parts.append(f"next train {into}: {first['train']} {day}at {first['expected']}{late}")
    return "; ".join(parts) + "."


class FakeLive:
    """A fixed Rovaniemi morning, for the preview and tests."""

    def __init__(self, clock: Any = None) -> None:
        self._clock = clock or (lambda: datetime(2026, 12, 4, 9, 0, tzinfo=UTC))

    async def now(self, town: Town | None = None) -> dict[str, Any]:
        trains = [
            {"train": "InterCity 35", "from": "Helsinki", "at": "14:41", "expected": "14:41", "late_minutes": 0},
            {"train": "InterCity 23", "from": "Helsinki", "at": "16:46", "expected": "16:52", "late_minutes": 6},
            {"train": "InterCity 25", "from": "Helsinki", "at": "20:23", "expected": "20:23", "late_minutes": 0},
        ]
        camera = {"name": CAMERA["name"], "image": f"{CAMERA_IMAGE}?t=202612040852", "at": "10:52"}
        road = {"air_c": -10.2, "road_c": -8.9, "wind_ms": 0.8, "at": "10:55"}
        timelapse = [
            {"image": f"{CAMERA_IMAGE}?versionId=sample{i:04d}x", "at": f"{3 + i // 3:02d}:{(i % 3) * 20:02d}"} for i in range(FRAMES)
        ]
        spot = spot_of(town)
        if spot["key"] != "rovaniemi":  # another town: only its name and daylight are made up from Rovaniemi's morning
            return assemble(self._clock(), trains if spot["station"] else None, None, road if spot["road"] else None, [], spot=spot)
        return assemble(self._clock(), trains, camera, road, timelapse)


# ---------- the aurora oval over Lapland (NOAA SWPC OVATION, every 5 minutes) ----------

OVATION_URL: Final = "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json"
OVATION_SOURCE: Final = {
    "name": "NOAA SWPC aurora forecast (OVATION)",
    "url": "https://www.swpc.noaa.gov/products/aurora-30-minute-forecast",
}
BOX: Final = {"south": 56, "north": 78, "west": -5, "east": 55}  # Fennoscandia and around it, 1 degree cells


def oval_view(raw: object) -> dict[str, Any] | None:
    """The chance of aurora (0 to 100) in each 1 degree cell of the box, rows from north to south, west to east."""
    coords = raw.get("coordinates") if isinstance(raw, dict) else None
    if not isinstance(coords, list):
        return None
    grid: dict[tuple[int, int], int] = {}
    for c in coords:
        if isinstance(c, list) and len(c) == 3 and all(isinstance(v, (int, float)) for v in c):
            lng, lat = int(c[0]), int(c[1])
            lng = lng - 360 if lng > 180 else lng  # NOAA counts 0 to 359 east
            if BOX["west"] <= lng <= BOX["east"] and BOX["south"] <= lat <= BOX["north"]:
                grid[(lng, lat)] = max(0, min(100, int(c[2])))
    if len(grid) < 100:
        return None
    rows = [[grid.get((lng, lat), 0) for lng in range(BOX["west"], BOX["east"] + 1)] for lat in range(BOX["north"], BOX["south"] - 1, -1)]
    here = grid.get((round(LNG), round(LAT)), 0)
    return {
        **BOX,
        "rows": rows,
        "here": here,
        "at": clock(raw.get("Forecast Time")) if isinstance(raw, dict) else None,
        "source": OVATION_SOURCE,
    }


LAPLAND: Final = {"south": 65, "north": 70, "west": 20, "east": 30}  # where the card's map looks
SEEN: Final = 10  # below this chance (%) everywhere over Lapland, NOAA's "now" has nothing to show there


def lapland_peak(oval: Mapping[str, Any] | None) -> int:
    """The highest chance in NOAA's grid over Lapland; 0 when there is no grid."""
    if not oval or not isinstance(oval.get("rows"), list):
        return 0
    north, west = int(oval["north"]), int(oval["west"])
    best = 0
    for i, row in enumerate(oval["rows"]):
        lat = north - i
        if LAPLAND["south"] <= lat <= LAPLAND["north"] and isinstance(row, list):
            best = max([best, *(int(v) for j, v in enumerate(row) if LAPLAND["west"] <= west + j <= LAPLAND["east"])])
    return best


def kp_oval(kp: float) -> dict[str, Any]:
    """Tonight's band, estimated from the Kp forecast when NOAA's "now" grid is empty over Lapland (by day the oval is
    on the night side of the Earth). A plain model, labelled as an estimate on the card: the band's southern edge at
    magnetic midnight sits near 66 - 2 Kp degrees magnetic latitude (the same rule as "Kp needed overhead"), its middle
    3.5 degrees north of that, and here magnetic latitude is about 3.2 degrees below the map's."""
    kp = max(0.0, min(9.0, kp))
    middle, width, peak = 66.0 - 2.0 * kp + 3.5, 1.8 + 0.2 * kp, min(60.0, 10.0 + 10.0 * kp)

    def chance(lat: int, lng: int = round(LNG)) -> int:
        edge = min(1.0, (lng - BOX["west"]) / 12, (BOX["east"] - lng) / 12)  # fades out at the box's ends: no hard edge
        return round(peak * max(0.0, edge) * math.exp(-((((lat - 3.2) - middle) / width) ** 2)))

    lngs = range(BOX["west"], BOX["east"] + 1)
    rows = [[chance(lat, lng) for lng in lngs] for lat in range(BOX["north"], BOX["south"] - 1, -1)]
    return {**BOX, "rows": rows, "here": chance(round(LAT)), "at": None, "estimate": True, "kp": round(kp, 1), "source": OVATION_SOURCE}


# Live cameras: the owners' own YouTube streams with embedding allowed (checked 4 Dec 2026). The card plays them in
# the owner's player, muted, only when tapped; nothing is copied or re-streamed.
LIVE_TOWN: Final = {
    "video": "LfY3ThzoXlw",
    "name": "Santa Claus Village",
    "by": "City of Rovaniemi",
    "url": "https://www.youtube.com/watch?v=LfY3ThzoXlw",
}
LIVE_SKY: Final = {
    "video": "wT8Zhh9MBEE",
    "name": "Apukka Resort, Rovaniemi",
    "by": "Apukka Resort",
    "url": "https://www.youtube.com/watch?v=wT8Zhh9MBEE",
}

SPACE_LAYER: Final = "VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance"
SPACE_SOURCE: Final = {
    "name": "NASA GIBS, VIIRS NOAA-20 Day/Night Band",
    "url": "https://www.earthdata.nasa.gov/data/tools/gibs",
    "licence": "NASA imagery, free to use with credit",
}


def space_view(now: datetime) -> dict[str, Any]:
    """Last night over Lapland from space: NASA's night-time satellite picture (city lights, moonlit clouds, and the
    aurora when it was out during the pass). The satellite passes around 00 to 03 UTC, so before 05 UTC the newest
    full night is yesterday's."""
    day = now.astimezone(UTC).date() - timedelta(days=1 if now.astimezone(UTC).hour < 5 else 0)
    return {"layer": SPACE_LAYER, "date": day.isoformat(), "source": SPACE_SOURCE}


class Sky(Protocol):
    async def oval(self) -> dict[str, Any] | None: ...


class Ovation:
    """NOAA's grid over HTTP, one shared answer for 5 minutes."""

    def __init__(self, *, timeout: float = 4.0, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.timeout = timeout
        self._client = httpx.AsyncClient(transport=transport, headers={"user-agent": "findland-mcp/0.1"}, follow_redirects=False)
        self._cache: Cache[dict[str, Any]] = Cache(seconds=300, size=2)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def oval(self) -> dict[str, Any] | None:
        found, hit = self._cache.get("oval")
        if found and hit is not None:
            return hit
        started, outcome, out = time.monotonic(), "ok", None
        try:
            async with asyncio.timeout(self.timeout):
                resp = await self._client.get(OVATION_URL, timeout=self.timeout)
            if resp.status_code >= 400:
                outcome = f"HTTP {resp.status_code}"
            else:
                out = oval_view(resp.json()) if len(resp.content) <= MAX_BODY else None
                outcome = "ok" if out else "unreadable"
        except (httpx.HTTPError, TimeoutError, ValueError) as e:
            outcome = type(e).__name__
        finally:
            emit("live.call", {"service": "noaa", "tool": "ovation", "ms": round((time.monotonic() - started) * 1000), "outcome": outcome})
        if out:
            self._cache.put("oval", out)
        return out


class FakeSky:
    """A clear evening: a band of aurora across northern Lapland, strongest around 69 to 70 degrees."""

    async def oval(self) -> dict[str, Any] | None:
        coords = [
            [lng, lat, round(45 * math.exp(-(((lat - 69.5) / 1.6) ** 2)) * (0.75 + 0.25 * math.sin(lng / 4)))]
            for lng in range(BOX["west"], BOX["east"] + 1)
            for lat in range(BOX["south"], BOX["north"] + 1)
        ]
        return oval_view({"coordinates": coords, "Forecast Time": "2026-12-04T19:35:00Z"})
