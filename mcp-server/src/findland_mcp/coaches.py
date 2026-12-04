"""Coaches and trains between Lapland towns, from Digitransit's whole-of-Finland router (Routing API v2, the
`finland` router, CC BY 4.0): Rovaniemi to Levi or Saariselkä, Kittilä airport to Levi, Kolari station to Ylläs.
The router loads the national coach feed Fintraffic compiles from Matkahuolto's timetables (OnniBus, Eskelisen Lapin
Linjat, Tunturilinjat, Liikenne Rundgren, YlläsExpress and others) and VR's trains, with the walks at each end.
Coaches run a few times a day, so the search looks 24 hours ahead, and a change costs the router ten minutes.
Rules as in transit.py: the subscription key (DIGITRANSIT_KEY) goes only in the `digitransit-subscription-key`
header, never in a URL or a log line; without a key nothing is sent. Nothing about a person is sent, only the two
points and the time. Fail-soft: no key, a refused key (401/403), a slow or broken answer give None, never an error,
never a wait past `timeout`. Answers are kept 60 seconds. One log line per outside call, with no place or time in it.
"""

import asyncio
import math
import time
from collections.abc import Mapping
from datetime import datetime, timedelta
from typing import Any, Final, NamedTuple, Protocol

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit
from findland_mcp.transit import KEY_SHAPE, MAX_BODY, MAX_LEGS, MAX_LINE, MODE_SHAPE, clean, leg_time, local, moment, plan_request, point

FINLAND_URL: Final = "https://api.digitransit.fi/routing/v2/finland/gtfs/v1"
COACH_SOURCE: Final = {"name": "Digitransit", "url": "https://digitransit.fi/en/developers/", "licence": "CC BY 4.0, © Digitransit 2026"}
TRIPS: Final = 3
ASK: Final = 8  # itineraries asked of the router: some leave too early, walk too far or change too often
WINDOW: Final = "PT24H"  # the router's own ceiling for a search window
LONG_WALK: Final = 3000.0  # metres: a trip that is only a walk longer than this is no trip
CHANGE_WORTH: Final = timedelta(minutes=30)  # a change is not worth less than this, at either end of the trip
QUERY: Final = """query Coaches($origin: PlanLabeledLocationInput!, $destination: PlanLabeledLocationInput!,
  $dateTime: PlanDateTimeInput!, $first: Int!, $searchWindow: Duration!) {
  planConnection(origin: $origin, destination: $destination, dateTime: $dateTime, first: $first,
    searchWindow: $searchWindow, preferences: {transit: {transfer: {cost: 600, maximumAdditionalTransfers: 1}}}) {
    edges {
      node {
        start
        end
        duration
        numberOfTransfers
        walkDistance
        legs {
          mode
          route { shortName agency { name } }
          from { name }
          to { name }
          start { scheduledTime estimated { time } }
          end { scheduledTime estimated { time } }
        }
      }
    }
  }
}"""


class Found(NamedTuple):
    leave: datetime
    arrive: datetime
    changes: int
    trip: dict[str, Any]


def coach_request(origin: Mapping[str, Any], destination: Mapping[str, Any], when: datetime) -> dict[str, Any] | None:
    """The GraphQL body: the town router's places and time (transit.plan_request), with this query, more itineraries
    and a 24-hour window. None when either place has no usable coordinates."""
    body = plan_request(origin, destination, when)
    if body is None:
        return None
    return {"query": QUERY, "variables": {**body["variables"], "first": ASK, "searchWindow": WINDOW}}


def metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    """As the crow flies, on a round Earth."""
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 2 * 6_371_000 * math.asin(min(1.0, math.sqrt(h)))


def number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
        return None
    return float(value)


def coach_trip(node: object, origin_name: str, destination_name: str, crow: float) -> Found | None:
    """One itinerary, or None when it is unreadable or only a walk longer than LONG_WALK."""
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
        agency = route.get("agency") if isinstance(route, dict) else None
        legs.append(
            {
                "mode": mode if MODE_SHAPE.fullmatch(mode) else "OTHER",
                "line": (clean(route.get("shortName"), MAX_LINE) or None) if isinstance(route, dict) else None,
                "operator": (clean(agency.get("name")) or None) if isinstance(agency, dict) else None,
                "from": clean(frm.get("name") if isinstance(frm, dict) else None) or (origin_name if i == 0 else legs[-1]["to"]),
                "to": clean(to.get("name") if isinstance(to, dict) else None) or (destination_name if i == len(raw_legs) - 1 else ""),
                "leave": leave.strftime("%H:%M"),
                "arrive": arrive.strftime("%H:%M"),
            }
        )
    rides = sum(1 for leg in legs if leg["mode"] != "WALK")
    walked = number(node.get("walkDistance"))
    if rides == 0 and (walked if walked is not None else crow) > LONG_WALK:
        return None
    start, end = moment(node.get("start")) or first, moment(node.get("end")) or last
    if start is None or end is None:
        return None
    seconds = number(node.get("duration"))
    if seconds is None:
        seconds = (end - start).total_seconds()
    changes = node.get("numberOfTransfers")
    if isinstance(changes, bool) or not isinstance(changes, int) or changes < 0:
        changes = max(0, rides - 1)
    trip = {
        "leave": start.strftime("%H:%M"),
        "arrive": end.strftime("%H:%M"),
        "minutes": max(0, round(seconds / 60)),
        "day": start.date().isoformat(),
        "legs": legs,
    }
    return Found(start, end, changes, trip)


def fewer_changes(found: list[Found]) -> list[Found]:
    """Drop a trip when another with fewer changes covers about the same hours: it may leave earlier and arrive later
    by CHANGE_WORTH for each change it saves."""

    def covered(a: Found, b: Found) -> bool:
        slack = CHANGE_WORTH * (a.changes - b.changes)
        return b.changes < a.changes and b.leave >= a.leave - slack and b.arrive <= a.arrive + slack

    return [a for a in found if not any(covered(a, b) for b in found)]


def route_view(
    raw: object, origin: Mapping[str, Any], destination: Mapping[str, Any], after: datetime | None = None
) -> dict[str, Any] | None:
    """Up to TRIPS trips from a planConnection answer, soonest first, none leaving before `after`, fewer changes
    preferred, times as Finnish HH:MM with the day of leaving. None when the answer is not a plan (an error, or
    another shape); `trips` is empty when no trip was found."""
    data = raw.get("data") if isinstance(raw, dict) else None
    plan = data.get("planConnection") if isinstance(data, dict) else None
    edges = plan.get("edges") if isinstance(plan, dict) else None
    if not isinstance(edges, list):
        return None
    origin_name, destination_name = clean(origin.get("name")) or "Start", clean(destination.get("name")) or "Destination"
    a, b = point(origin), point(destination)
    crow = metres(a, b) if a and b else math.inf
    earliest = local(after).replace(second=0, microsecond=0) if after else None
    found: list[Found] = []
    for edge in edges[: ASK * 3]:
        t = coach_trip(edge.get("node") if isinstance(edge, dict) else None, origin_name, destination_name, crow)
        if t and (earliest is None or t.leave >= earliest) and t.trip not in [f.trip for f in found]:
            found.append(t)
    kept = sorted(fewer_changes(found), key=lambda t: (t.leave, t.changes, t.arrive))
    return {"from": origin_name, "to": destination_name, "trips": [t.trip for t in kept[:TRIPS]], "source": COACH_SOURCE}


class Coaches(Protocol):
    async def route(self, origin: dict[str, Any], destination: dict[str, Any], when: datetime) -> dict[str, Any] | None: ...


class DigitransitFinland:
    """Trips over HTTP from the finland router, one shared answer per trip asked for 60 seconds. Without a key it is
    not configured and sends nothing."""

    def __init__(self, key: str | None, *, timeout: float = 10.0, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.timeout = timeout
        key = (key or "").strip()
        self._key = key if KEY_SHAPE.fullmatch(key) else ""
        headers = {"accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[dict[str, Any]] = Cache(seconds=60, size=64)

    def __repr__(self) -> str:
        return f"DigitransitFinland(configured={self.configured})"

    @property
    def configured(self) -> bool:
        return bool(self._key)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def route(self, origin: dict[str, Any], destination: dict[str, Any], when: datetime) -> dict[str, Any] | None:
        body = coach_request(origin, destination, when) if self.configured else None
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
                    FINLAND_URL, json=body, headers={"digitransit-subscription-key": self._key}, timeout=self.timeout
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
                {"service": "digitransit", "tool": "coaches", "ms": round((time.monotonic() - started) * 1000), "outcome": outcome},
            )
        if out is not None:
            self._cache.put(ask, out)
        return out


def sample_plan(origin: Mapping[str, Any], destination: Mapping[str, Any], when: datetime) -> dict[str, Any]:
    """A planConnection answer in Digitransit's shape: a coach every four hours, three hours on the road, with a walk
    at each end. The stops and the operator are placeholders, not a real timetable."""
    base = local(when).replace(second=0, microsecond=0) + timedelta(minutes=20)

    def at(t: datetime) -> dict[str, Any]:
        return {"scheduledTime": t.isoformat(), "estimated": None}

    def leg(mode: str, frm: str, to: str, t0: datetime, t1: datetime) -> dict[str, Any]:
        route = {"shortName": None, "agency": {"name": "Coach operator (sample)"}} if mode == "BUS" else None
        return {"mode": mode, "route": route, "from": {"name": frm}, "to": {"name": to}, "start": at(t0), "end": at(t1)}

    edges = []
    for n in range(TRIPS):
        t = base + timedelta(hours=4 * n)
        m = [t + timedelta(minutes=x) for x in (0, 10, 15, 195, 205)]
        legs = [
            leg("WALK", clean(origin.get("name")) or "Start", "Bus station", m[0], m[1]),
            leg("BUS", "Bus station", "Coach stop", m[2], m[3]),
            leg("WALK", "Coach stop", clean(destination.get("name")) or "Destination", m[3], m[4]),
        ]
        node = {"start": m[0].isoformat(), "end": m[4].isoformat(), "duration": 205 * 60, "numberOfTransfers": 0, "legs": legs}
        edges.append({"node": {**node, "walkDistance": 1200.0}})
    return {"data": {"planConnection": {"edges": edges}}}


class FakeCoaches:
    """A fixed timetable for the preview and tests: three coaches, 20 minutes, 4 h 20 and 8 h 20 after `when`."""

    async def route(self, origin: dict[str, Any], destination: dict[str, Any], when: datetime) -> dict[str, Any] | None:
        if coach_request(origin, destination, when) is None:
            return None
        return route_view(sample_plan(origin, destination, when), origin, destination, when)
