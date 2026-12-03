"""Finnish public context for a business, each as a fact with its source, licence and read time:
the company register entry (PRH/YTJ) and the weather forecast at the time asked (Finnish Meteorological Institute).

The forecast comes through Aura (https://github.com/trotor/aura, MIT, by Futuai), an MCP server for Finland's open
data at https://aura.futuai.fi/mcp, called as an MCP client like the FindLand app: `query_source` on the dataset
`fmi-fmi::forecast::edited::weather::scandinavia::point::simple` with `place`, `parameters`, `starttime`,
`endtime`. The register check uses the search Aura's catalogue gives for PRH (dataset `prh-ytj-yrityshaku`):
Aura's `query_source` can only fetch that dataset's example search, not one by name, so this module calls the same
open PRH address itself, `avoindata.prh.fi/opendata-ytj-api/v3/companies?name=&location=`.

Rules: only a business's name, its town and a time are ever sent; never a guest's. Fail-soft: slow, down or
unreadable means no fact, never an error and never a wait past `timeout`. Answers are kept 30 minutes. A cap on
calls per minute for this process. One log line per outside call, like the FindLand app's.
"""

import asyncio
import json
import math
import re
import time
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Final, Protocol
from urllib.parse import urlencode

import httpx

from findland_mcp.limits import Cache, Limiter
from findland_mcp.log import emit
from findland_mcp.rank import HELSINKI, Local, normalise
from findland_mcp.views import MONTHS

AURA_URL: Final = "https://aura.futuai.fi/mcp"
PRH_URL: Final = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies"
FORECAST: Final = "fmi-fmi::forecast::edited::weather::scandinavia::point::simple"
PARAMETERS: Final = "Temperature,WeatherSymbol3,WindSpeedMS"
KEEP_SECONDS: Final = 1800
CC_BY: Final = "CC BY 4.0"
MAX_BODY: Final = 1_000_000

# FMI's WeatherSymbol3 codes, in words.
SKY: Final[dict[int, str]] = {
    1: "clear",
    2: "partly cloudy",
    3: "cloudy",
    21: "light showers",
    22: "showers",
    23: "heavy showers",
    31: "light rain",
    32: "rain",
    33: "heavy rain",
    41: "light snow showers",
    42: "snow showers",
    43: "heavy snow showers",
    51: "light snow",
    52: "snow",
    53: "heavy snow",
    61: "thundershowers",
    62: "heavy thundershowers",
    63: "thunder",
    64: "heavy thunder",
    71: "light sleet showers",
    72: "sleet showers",
    73: "heavy sleet showers",
    81: "light sleet",
    82: "sleet",
    83: "heavy sleet",
    91: "haze",
    92: "fog",
}
# PRH's company situation codes (its /description?code= list).
SITUATIONS: Final[dict[str, str]] = {"SELTILA": "in liquidation", "KONK": "bankrupt", "SANE": "in re-organisation"}
FORMS: Final = frozenset({"oy", "oyj", "ab", "abp", "ltd", "ky", "ay", "tmi", "osk", "ry", "inc", "llc"})


class Context(Protocol):
    async def company(self, name: str, town: str) -> dict[str, Any] | None: ...

    async def weather(self, town: str, at: Local) -> dict[str, Any] | None: ...


def fold(text: str) -> str:
    """A company name as compared: `rank.normalise` (case, accents, spaces), no punctuation, no company form.
    "Polar Lapland Oy" is "polar lapland"."""
    words = re.sub(r"[^\w]+", " ", normalise(text)).split()
    while words and words[-1] in FORMS:
        words.pop()
    while words and words[0] in FORMS:
        words.pop(0)
    return " ".join(words)


def date_label(iso: str) -> str:
    y, m, d = (int(x) for x in iso[:10].split("-"))
    return f"{d} {MONTHS[m - 1]} {y}"


def when_label(at: Local) -> str:
    """ "Fri 4 Dec 10:00": `Local.label` with the date in it."""
    day, clock = at.label().split(" ", 1)
    return f"{day} {at.day.day} {MONTHS[at.day.month - 1]} {clock}"


def number(value: object) -> float | None:
    """A finite number, or None (FMI sends NaN for a value it does not have)."""
    return float(value) if isinstance(value, int | float) and not isinstance(value, bool) and math.isfinite(value) else None


def utc_hour(at: Local) -> str:
    """The forecast hour for a Helsinki clock time, in UTC as FMI asks for it."""
    local = datetime(at.day.year, at.day.month, at.day.day, at.hour, tzinfo=HELSINKI)
    return local.astimezone(UTC).strftime("%Y-%m-%dT%H:00:00Z")


NOT_FOUND: Final[dict[str, Any]] = {"about": "register", "status": "not_found"}  # a marker, never shown


def company_fact(name: str, town: str, found: Mapping[str, Any], read_at: str) -> dict[str, Any]:
    """The register entry for the business: an active company (no end date) one of whose current names, its legal
    name or a registered parallel or auxiliary trade name, is `name` (compared by `fold`). Nothing matching
    exactly, or only ended companies: `NOT_FOUND`, which is kept in structuredContent and never said as a fact
    (a near miss like "Lapland Safaris" against "Lapland Safaris Group Oy" proves nothing)."""
    want = fold(name)
    for c in found.get("companies") or []:
        if not isinstance(c, Mapping) or c.get("endDate"):
            continue  # an ended company is never shown for a business that is trading
        names = [n for n in c.get("names") or [] if isinstance(n, Mapping) and n.get("name") and not n.get("endDate")]
        if not any(fold(str(n["name"])) == want for n in names):
            continue
        bid = str((c.get("businessId") or {}).get("value") or "")
        if not bid:
            continue
        legal = next((str(n["name"]) for n in names if n.get("type") == "1"), name)
        value = f"Registered as {legal}" + (f" (trade name {name})" if fold(legal) != want else "")
        value += f", Business ID {bid}"
        if isinstance(c.get("registrationDate"), str):
            value += f", since {date_label(c['registrationDate'])}"
        situations = [SITUATIONS.get(str(s.get("type")), "") for s in c.get("companySituations") or [] if isinstance(s, Mapping)]
        if any(situations):
            value += ", " + ", ".join(x for x in situations if x)
        return {"about": "register", "value": value, "source": f"{PRH_URL}?businessId={bid}", "read_at": read_at, "license": CC_BY}
    return dict(NOT_FOUND)


def weather_fact(town: str, at: Local, answer: Mapping[str, Any]) -> dict[str, Any] | None:
    """The forecast for that hour from Aura's query_source answer; None when the hour is not in it."""
    want = utc_hour(at)
    got: dict[str, float] = {}
    for row in answer.get("rows") or []:
        if isinstance(row, Mapping) and row.get("time") == want and (v := number(row.get("value"))) is not None:
            got[str(row.get("parameter"))] = v  # NaN and anything not a number are left out, one by one
    temp = got.get("Temperature")
    if temp is None:  # no temperature for that hour: no forecast fact
        return None
    value = f"Forecast for {when_label(at)} in {town}: {round(temp):d} °C"
    symbol = got.get("WeatherSymbol3")
    sky = SKY.get(int(symbol)) if symbol is not None else None
    if sky:
        value += f", {sky}"
    wind = got.get("WindSpeedMS")
    if wind is not None:
        value += f", wind {round(wind):d} m/s"
    prov: Mapping[str, Any] = p if isinstance(p := answer.get("provenance"), Mapping) else {}
    source = str(prov.get("source_url") or "https://opendata.fmi.fi/")
    licence = str(prov.get("license") or "")
    return {
        "about": "weather",
        "value": value,
        "source": source if source.startswith("https://") else "https://opendata.fmi.fi/",
        "read_at": str(prov.get("retrieved_at") or datetime.now(UTC).isoformat(timespec="seconds")),
        "license": CC_BY if "Attribution 4.0" in licence or not licence else licence[:40],
        "via": "Aura",
    }


@dataclass
class OpenData:
    """The live context: PRH for the register, Aura for the forecast."""

    aura_url: str = AURA_URL
    prh_url: str = PRH_URL
    timeout: float = 4.0
    transport: httpx.AsyncBaseTransport | None = None
    clock: Any = time.monotonic
    _limiter: Limiter = field(init=False)
    _companies: Cache[dict[str, Any] | None] = field(init=False)
    _forecasts: Cache[dict[str, Any] | None] = field(init=False)
    _pending: dict[str, "asyncio.Future[dict[str, Any] | None]"] = field(default_factory=dict)
    _ids: int = 0

    def __post_init__(self) -> None:
        headers = {"user-agent": "findland-mcp/0.1", "accept": "application/json, text/event-stream"}
        self._client = httpx.AsyncClient(transport=self.transport, headers=headers, follow_redirects=False)
        self._limiter = Limiter(per_minute=30, burst=10, total_per_minute=60, clock=self.clock)
        self._companies = Cache(seconds=KEEP_SECONDS, clock=self.clock)
        self._forecasts = Cache(seconds=KEEP_SECONDS, clock=self.clock)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def company(self, name: str, town: str) -> dict[str, Any] | None:
        key = f"{fold(name)}|{fold(town)}"
        hit, kept = self._companies.get(key)
        if hit:
            return kept
        return await self._shared(f"company|{key}", lambda: self._fetch_company(name, town, key))

    async def weather(self, town: str, at: Local) -> dict[str, Any] | None:
        key = f"{fold(town)}|{utc_hour(at)}"
        hit, kept = self._forecasts.get(key)
        if hit:
            return kept
        return await self._shared(f"weather|{key}", lambda: self._fetch_weather(town, at, key))

    async def _shared(self, key: str, fetch: Callable[[], Awaitable[dict[str, Any] | None]]) -> dict[str, Any] | None:
        """One outside call per key at a time: a search's prefetch and the get_business right after it await the
        same one. Shielded, so one caller giving up does not cancel it for the others."""
        running = self._pending.get(key)
        if running is None:
            running = asyncio.ensure_future(fetch())
            self._pending[key] = running
            running.add_done_callback(lambda _: self._pending.pop(key, None))
        return await asyncio.shield(running)

    async def _fetch_company(self, name: str, town: str, key: str) -> dict[str, Any] | None:
        body = await self._get("prh", "companies", f"{self.prh_url}?{urlencode({'name': name, 'location': town})}")
        if body is None:
            return None
        try:
            fact = company_fact(name, town, body, datetime.now(UTC).isoformat(timespec="seconds"))
        except (AttributeError, KeyError, TypeError, ValueError) as e:  # an answer of another shape: no fact
            emit("context.unreadable", {"service": "prh", "error": type(e).__name__})
            return None
        self._companies.put(key, fact)
        return fact

    async def _fetch_weather(self, town: str, at: Local, key: str) -> dict[str, Any] | None:
        hour = utc_hour(at)
        filters = {"place": [town], "parameters": [PARAMETERS], "starttime": [hour], "endtime": [hour]}
        answer = await self._tool("query_source", {"dataset_id": FORECAST, "filters": filters, "max_rows": 10})
        if answer is None:
            return None
        try:
            fact = weather_fact(town, at, answer)
        except (AttributeError, KeyError, TypeError, ValueError) as e:
            emit("context.unreadable", {"service": "aura", "error": type(e).__name__})
            return None
        self._forecasts.put(key, fact)  # an hour outside the forecast is kept too: asking again will not change it
        return fact

    async def _get(self, service: str, what: str, url: str) -> dict[str, Any] | None:
        return await self._send(service, what, lambda limit: self._client.get(url, timeout=limit))

    async def _tool(self, name: str, args: Mapping[str, Any]) -> dict[str, Any] | None:
        self._ids += 1
        body = {"jsonrpc": "2.0", "id": self._ids, "method": "tools/call", "params": {"name": name, "arguments": dict(args)}}
        message = await self._send("aura", name, lambda limit: self._client.post(self.aura_url, json=body, timeout=limit))
        if message is None:
            return None
        result = message.get("result")
        if not isinstance(result, Mapping) or result.get("isError"):
            return None
        sc = result.get("structuredContent")
        return dict(sc) if isinstance(sc, Mapping) and not sc.get("error") else None

    async def _send(self, service: str, what: str, request: Any) -> dict[str, Any] | None:
        """One outside call, at most `timeout` seconds, one log line. None for anything but a readable answer."""
        started = time.monotonic()
        outcome, out = "ok", None
        try:
            if self._limiter.wait(service):
                outcome = "rate_capped"
                return None
            async with asyncio.timeout(self.timeout):
                resp: httpx.Response = await request(self.timeout)
            if resp.status_code >= 400:
                outcome = f"HTTP {resp.status_code}"
                return None
            out = _json(resp.content[:MAX_BODY], resp.headers.get("content-type", ""))
            if out is None:
                outcome = "unreadable"
            return out
        except (httpx.HTTPError, TimeoutError) as e:
            outcome = type(e).__name__
            return None
        finally:
            ms = round((time.monotonic() - started) * 1000)
            emit("context.call", {"service": service, "tool": what, "ms": ms, "outcome": outcome})


def _json(raw: bytes, content_type: str) -> dict[str, Any] | None:
    try:
        text = raw.decode("utf-8")
        if "text/event-stream" in content_type:
            text = next(line[5:] for line in text.splitlines() if line.startswith("data:"))
        out = json.loads(text)
    except (UnicodeDecodeError, StopIteration, ValueError):
        return None
    return out if isinstance(out, dict) else None


@dataclass
class FakeContext:
    """Fixed answers for tests and fixture mode; `delay` and `fail` to test the fail-soft path."""

    delay: float = 0.0
    fail: bool = False
    calls: list[tuple[str, str]] = field(default_factory=list)

    async def company(self, name: str, town: str) -> dict[str, Any] | None:
        self.calls.append(("company", f"{name}|{town}"))
        await asyncio.sleep(self.delay)
        if self.fail:
            return None
        found = {
            "companies": [
                {
                    "businessId": {"value": "1234567-8"},
                    "names": [{"name": f"{name} Oy", "type": "1"}, {"name": name, "type": "3"}],
                    "registrationDate": "2012-03-01",
                }
            ]
        }
        return company_fact(name, town, found, "2026-12-03T08:00:00+00:00")

    async def weather(self, town: str, at: Local) -> dict[str, Any] | None:
        self.calls.append(("weather", f"{town}|{at.iso()}"))
        await asyncio.sleep(self.delay)
        if self.fail:
            return None
        rows = [
            {"time": utc_hour(at), "parameter": "Temperature", "value": -12.4},
            {"time": utc_hour(at), "parameter": "WeatherSymbol3", "value": 1.0},
            {"time": utc_hour(at), "parameter": "WindSpeedMS", "value": 3.2},
        ]
        prov = {
            "source_url": "https://opendata.fmi.fi/wfs",
            "license": "Creative Commons Attribution 4.0",
            "retrieved_at": "2026-12-03T08:00:00+00:00",
        }
        return weather_fact(town, at, {"rows": rows, "provenance": prov})
