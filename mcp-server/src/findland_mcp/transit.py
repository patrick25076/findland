"""Public transport in Rovaniemi, from Digitransit's journey planner (Routing API v2, the Waltti router, CC BY 4.0):
the next trips between two places on the town's local buses (Linkkari, the Waltti feed "Rovaniemi", 237.zip), with
the walks to and from the stops, and trains, which the same router knows. Linkkari has no stop at the airport: a trip
from there walks to the nearest stop or is a walk.
Rules: the subscription key (DIGITRANSIT_KEY) goes only in the `digitransit-subscription-key` header, never in a URL
or a log line; without a key nothing is sent. Nothing about a person is sent, only the two points and the time.
Fail-soft: no key, a refused key (401/403), a slow or broken answer give None, never an error, never a wait past
`timeout`. Answers are kept 60 seconds. One log line per outside call, with no place or time in it.
"""

import asyncio
import math
import re
import time
from collections.abc import Mapping
from datetime import datetime, timedelta
from typing import Any, Final, Protocol

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit
from findland_mcp.rank import HELSINKI

TRANSIT_URL: Final = "https://api.digitransit.fi/routing/v2/waltti/gtfs/v1"
TRANSIT_SOURCE: Final = {"name": "Digitransit", "url": "https://digitransit.fi/en/developers/", "licence": "CC BY 4.0, © Digitransit 2026"}
# Checked on OpenStreetMap on 4 Dec 2026: the airport's terminal building, Lordi's Square, the station building, the village.
PLACES: Final[dict[str, dict[str, Any]]] = {
    "airport": {"name": "Rovaniemi Airport", "lat": 66.5581, "lng": 25.8280},
    "centre": {"name": "Lordi's Square", "lat": 66.5025, "lng": 25.7305},
    "station": {"name": "Rovaniemi railway station", "lat": 66.4980, "lng": 25.7050},
    "santa claus village": {"name": "Santa Claus Village", "lat": 66.5433, "lng": 25.8458},
}
ALIASES: Final = {
    "airport": ("airport", "rvn", "rovaniemi airport", "lentoasema", "lentokenttä"),
    "centre": (
        "centre",
        "center",
        "city",
        "city centre",
        "city center",
        "downtown",
        "lordis square",
        "lordi square",
        "lordin aukio",
        "keskusta",
    ),
    "station": ("station", "train station", "railway station", "rautatieasema"),
    "santa claus village": ("santa", "santa claus", "santa claus village", "santa village", "arctic circle", "napapiiri"),
}
TRIPS: Final = 3
MAX_LEGS: Final = 12
MAX_NAME: Final = 60
MAX_LINE: Final = 12
MAX_ASK: Final = 200
MAX_BODY: Final = 2_000_000
KEY_SHAPE: Final = re.compile(r"[\x21-\x7e]{1,256}")  # what a header value may hold; anything else is not a key
MODE_SHAPE: Final = re.compile(r"[A-Z_]{1,20}")
QUERY: Final = """query Trips($origin: PlanLabeledLocationInput!, $destination: PlanLabeledLocationInput!,
  $dateTime: PlanDateTimeInput!, $first: Int!) {
  planConnection(origin: $origin, destination: $destination, dateTime: $dateTime, first: $first) {
    edges {
      node {
        start
        end
        duration
        legs {
          mode
          route { shortName }
          from { name }
          to { name }
          start { scheduledTime estimated { time } }
          end { scheduledTime estimated { time } }
        }
      }
    }
  }
}"""


def place_of(text: str) -> dict[str, Any] | None:
    """One of PLACES from a few plain words ("the airport", "RVN", "city centre", "train station", "Santa"). None when
    nothing matches, or when the words name two different places."""
    if not isinstance(text, str):
        return None
    words = " ".join(re.sub(r"[^a-z0-9äöå]+", " ", text[:MAX_ASK].lower().replace("'", "").replace("’", "")).split())
    found = {key for key, names in ALIASES.items() if any(f" {n} " in f" {words} " for n in names)}
    return dict(PLACES[found.pop()]) if len(found) == 1 else None


def clean(value: object, limit: int = MAX_NAME) -> str:
    """Text from the feed is untrusted: one line, printable characters only, at most `limit` of them."""
    if not isinstance(value, str):
        return ""
    return "".join(ch for ch in " ".join(value.split()) if ch.isprintable())[:limit].strip()


def local(when: datetime) -> datetime:
    """Finnish time: a time without a zone is read as Finnish already."""
    return when.replace(tzinfo=HELSINKI) if when.tzinfo is None else when.astimezone(HELSINKI)


def point(place: Mapping[str, Any]) -> tuple[float, float] | None:
    lat, lng = place.get("lat"), place.get("lng")
    if isinstance(lat, bool) or isinstance(lng, bool) or not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
        return None
    if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    return float(lat), float(lng)


def plan_request(origin: Mapping[str, Any], destination: Mapping[str, Any], when: datetime) -> dict[str, Any] | None:
    """The GraphQL body for planConnection, or None when either place has no usable coordinates. Times go to the
    minute, as Finnish time with its offset."""
    a, b = point(origin), point(destination)
    if a is None or b is None:
        return None

    def where(p: tuple[float, float], place: Mapping[str, Any], fallback: str) -> dict[str, Any]:
        return {"location": {"coordinate": {"latitude": p[0], "longitude": p[1]}}, "label": clean(place.get("name")) or fallback}

    return {
        "query": QUERY,
        "variables": {
            "origin": where(a, origin, "Start"),
            "destination": where(b, destination, "Destination"),
            "dateTime": {"earliestDeparture": local(when).isoformat(timespec="minutes")},
            "first": TRIPS,
        },
    }


def moment(iso: object) -> datetime | None:
    try:
        at = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return None
    return at.astimezone(HELSINKI) if at.tzinfo else None


def leg_time(raw: object) -> datetime | None:
    """A leg's LegTime: the real-time estimate when there is one, else the timetable."""
    if not isinstance(raw, dict):
        return None
    estimated = raw.get("estimated")
    return (moment(estimated.get("time")) if isinstance(estimated, dict) else None) or moment(raw.get("scheduledTime"))


def trip_view(node: object, origin_name: str, destination_name: str) -> tuple[datetime, dict[str, Any]] | None:
    raw_legs = node.get("legs") if isinstance(node, dict) else None
    if not isinstance(node, dict) or not isinstance(raw_legs, list) or not raw_legs or len(raw_legs) > MAX_LEGS:
        return None
    legs: list[dict[str, Any]] = []
    first: datetime | None = None
    last: datetime | None = None
    for i, leg in enumerate(raw_legs):
        if not isinstance(leg, dict):
            return None
        leave, arrive = leg_time(leg.get("start")), leg_time(leg.get("end"))
        if leave is None or arrive is None:
            return None
        first, last = first or leave, arrive
        mode = str(leg.get("mode") or "")
        route, frm, to = leg.get("route"), leg.get("from"), leg.get("to")
        legs.append(
            {
                "mode": mode if MODE_SHAPE.fullmatch(mode) else "OTHER",
                "line": (clean(route.get("shortName"), MAX_LINE) or None) if isinstance(route, dict) else None,
                "from": clean(frm.get("name") if isinstance(frm, dict) else None) or (origin_name if i == 0 else legs[-1]["to"]),
                "to": clean(to.get("name") if isinstance(to, dict) else None) or (destination_name if i == len(raw_legs) - 1 else ""),
                "leave": leave.strftime("%H:%M"),
                "arrive": arrive.strftime("%H:%M"),
            }
        )
    start, end = moment(node.get("start")) or first, moment(node.get("end")) or last
    if start is None or end is None:
        return None
    seconds = node.get("duration")
    if not isinstance(seconds, (int, float)) or isinstance(seconds, bool):
        seconds = (end - start).total_seconds()
    trip = {"leave": start.strftime("%H:%M"), "arrive": end.strftime("%H:%M"), "minutes": max(0, round(seconds / 60)), "legs": legs}
    return start, trip


def route_view(
    raw: object, origin: Mapping[str, Any], destination: Mapping[str, Any], after: datetime | None = None
) -> dict[str, Any] | None:
    """Up to TRIPS trips from a planConnection answer, soonest first, none leaving before `after`, times as Finnish
    HH:MM. None when the answer is not a plan (an error, or another shape); `trips` is empty when no trip was found."""
    data = raw.get("data") if isinstance(raw, dict) else None
    plan = data.get("planConnection") if isinstance(data, dict) else None
    edges = plan.get("edges") if isinstance(plan, dict) else None
    if not isinstance(edges, list):
        return None
    origin_name, destination_name = clean(origin.get("name")) or "Start", clean(destination.get("name")) or "Destination"
    earliest = local(after).replace(second=0, microsecond=0) if after else None
    found = [trip_view(e.get("node") if isinstance(e, dict) else None, origin_name, destination_name) for e in edges[: TRIPS * 4]]
    kept = sorted((t for t in found if t and (earliest is None or t[0] >= earliest)), key=lambda t: t[0])
    return {"from": origin_name, "to": destination_name, "trips": [t[1] for t in kept[:TRIPS]], "source": TRANSIT_SOURCE}


class Transit(Protocol):
    async def route(self, origin: dict[str, Any], destination: dict[str, Any], when: datetime) -> dict[str, Any] | None: ...


class Digitransit:
    """Trips over HTTP from the Waltti router, one shared answer per trip asked for 60 seconds. Without a key it is
    not configured and sends nothing."""

    def __init__(self, key: str | None, *, timeout: float = 8.0, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.timeout = timeout
        key = (key or "").strip()
        self._key = key if KEY_SHAPE.fullmatch(key) else ""
        headers = {"accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[dict[str, Any]] = Cache(seconds=60, size=64)

    def __repr__(self) -> str:
        return f"Digitransit(configured={self.configured})"

    @property
    def configured(self) -> bool:
        return bool(self._key)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def route(self, origin: dict[str, Any], destination: dict[str, Any], when: datetime) -> dict[str, Any] | None:
        body = plan_request(origin, destination, when) if self.configured else None
        if body is None:
            return None
        v = body["variables"]
        ask = f"{v['origin']['location']}>{v['destination']['location']}@{v['dateTime']['earliestDeparture']}"
        found, hit = self._cache.get(ask)
        if found and hit is not None:
            return hit
        started, outcome, out = time.monotonic(), "ok", None
        try:
            async with asyncio.timeout(self.timeout):
                resp = await self._client.post(
                    TRANSIT_URL, json=body, headers={"digitransit-subscription-key": self._key}, timeout=self.timeout
                )
            if resp.status_code >= 400:
                outcome = f"HTTP {resp.status_code}"  # 401: no key or an unknown one; 403: refused or over the quota
            elif len(resp.content) > MAX_BODY:
                outcome = "too big"
            else:
                raw = resp.json()
                out = route_view(raw, origin, destination, when)
                outcome = "ok" if out is not None else "errors" if isinstance(raw, dict) and raw.get("errors") else "unreadable"
        except (httpx.HTTPError, TimeoutError, ValueError) as e:
            outcome = type(e).__name__
        finally:
            emit(
                "live.call",
                {"service": "digitransit", "tool": "route", "ms": round((time.monotonic() - started) * 1000), "outcome": outcome},
            )
        if out is not None:
            self._cache.put(ask, out)
        return out


def sample_plan(origin: Mapping[str, Any], destination: Mapping[str, Any], when: datetime) -> dict[str, Any]:
    """A planConnection answer in Digitransit's shape: Linkkari line 8 from the centre towards Napapiiri, every 30
    minutes, with a walk at each end."""
    base = local(when).replace(second=0, microsecond=0) + timedelta(minutes=5)

    def at(t: datetime) -> dict[str, Any]:
        return {"scheduledTime": t.isoformat(), "estimated": None}

    def leg(mode: str, line: str | None, frm: str, to: str, t0: datetime, t1: datetime) -> dict[str, Any]:
        route = {"shortName": line} if line else None
        return {"mode": mode, "route": route, "from": {"name": frm}, "to": {"name": to}, "start": at(t0), "end": at(t1)}

    edges = []
    for n in range(TRIPS):
        t = base + timedelta(minutes=30 * n)
        m = [t + timedelta(minutes=x) for x in (0, 4, 6, 24, 30)]
        legs = [
            leg("WALK", None, clean(origin.get("name")) or "Start", "Rovakadun pää P", m[0], m[1]),
            leg("BUS", "8", "Rovakadun pää P", "Napapiiri L", m[2], m[3]),
            leg("WALK", None, "Napapiiri L", clean(destination.get("name")) or "Destination", m[3], m[4]),
        ]
        edges.append({"node": {"start": m[0].isoformat(), "end": m[4].isoformat(), "duration": 30 * 60, "legs": legs}})
    return {"data": {"planConnection": {"edges": edges}}}


class FakeTransit:
    """A fixed timetable for the preview and tests: three trips on line 8, 5, 35 and 65 minutes after `when`."""

    async def route(self, origin: dict[str, Any], destination: dict[str, Any], when: datetime) -> dict[str, Any] | None:
        if plan_request(origin, destination, when) is None:
            return None
        return route_view(sample_plan(origin, destination, when), origin, destination, when)
