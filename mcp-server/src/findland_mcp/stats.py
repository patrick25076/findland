"""How busy a Lapland municipality is, month by month, from Statistics Finland's open accommodation statistics (Visit
Finland's Rudolf database on PxWeb, CC BY 4.0, no key): nights spent in all accommodation and the foreign share (table
116n), room occupancy and average room price (table 116x).
Statistics Finland publishes 11 of Lapland's 21 municipalities on their own. The other 10 are only counted inside a
sub-region (Ranua's sub-region, Rovaniemi's, is not published at all), so they answer for the smallest published area
that holds them, and `municipality` and `area` say which one.
Rules: nothing about a person is sent. Two small POST queries (every area asked here, the latest 24 months) answer every
municipality and month; kept 24 hours. The site loads table 116n slowly when it has not been asked for a while (about
45 seconds, then about 1 second while it stays warm), so the queries go on in the background up to `fill_timeout` and
fill the cache when they land; meanwhile an ask gets the last whole answer, or None.
Numbers are untrusted: whole numbers and percentages in a sane range only; a value held back for confidentiality (null
in the data) is None, never 0. One log line per outside call. Fail-soft: None, never an error, never a wait past
`timeout`.
"""

import asyncio
import itertools
import math
import re
import time
import unicodedata
from collections.abc import Callable
from typing import Any, Final, Protocol

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit

NIGHTS_URL: Final = "https://visitfinland.stat.fi/PXWeb/api/v1/en/VisitFinland/Majoitustilastot/116n.px"
ROOMS_URL: Final = "https://visitfinland.stat.fi/PXWeb/api/v1/en/VisitFinland/Majoitustilastot/116x.px"
STATS_SOURCE: Final = {
    "name": "Visit Finland (Rudolf), Statistics Finland",
    "url": "https://visitfinland.stat.fi/PXWeb/pxweb/en/VisitFinland/VisitFinland__Majoitustilastot/116n.px/",
    "licence": "CC BY 4.0",
}
REGION: Final = "alue_42_20210101"
COUNTRY: Final = "valtio_52_20200101"
MONTH: Final = "timeperiod_m"
CONTENTS: Final = "contentscode"
NIGHTS: Final = "matk-yot"
OCCUPANCY: Final = "matk-hkaste"  # occupancy rate of bedrooms, %
PRICE: Final = "hhinta"  # room price, eur
MONTHS: Final = 24  # every month twice: this year's and the year before
FILL_TIMEOUT: Final = 75.0  # a cold load of table 116n took 43 seconds on 4 Dec 2026
MAX_BODY: Final = 1_000_000
MAX_CELLS: Final = 20_000
MAX_NIGHTS: Final = 20_000_000  # all of Lapland in its busiest month is about 0.6 million
MAX_PRICE: Final = 10_000.0
PERIOD: Final = re.compile(r"([0-9]{4})M(0[1-9]|1[0-2])")

# What each area code covers, by the name shown and its kind.
AREAS: Final[dict[str, tuple[str, str]]] = {
    "4_19_***_***": ("Lapland", "region"),
    "4_19_191_698": ("Rovaniemi", "municipality"),
    "4_19_192_240": ("Kemi", "municipality"),
    "4_19_192_851": ("Tornio", "municipality"),
    "4_19_194_583": ("Pelkosenniemi", "municipality"),
    "4_19_194_732": ("Salla", "municipality"),
    "4_19_196_047": ("Enontekiö", "municipality"),
    "4_19_196_261": ("Kittilä", "municipality"),
    "4_19_196_273": ("Kolari", "municipality"),
    "4_19_196_498": ("Muonio", "municipality"),
    "4_19_197_148": ("Inari", "municipality"),
    "4_19_197_758": ("Sodankylä", "municipality"),
    "4_19_192_***": ("Kemi-Tornio (Kemi, Keminmaa, Simo, Tervola, Tornio)", "sub-region"),
    "4_19_193_***": ("Torniolaakso (Pello, Ylitornio)", "sub-region"),
    "4_19_194_***": ("Itä-Lappi (Kemijärvi, Pelkosenniemi, Posio, Salla, Savukoski)", "sub-region"),
    "4_19_197_***": ("Pohjois-Lappi (Inari, Sodankylä, Utsjoki)", "sub-region"),
}
MUNICIPALITIES: Final[dict[str, str]] = {
    "rovaniemi": "4_19_191_698",
    "kittilä": "4_19_196_261",
    "kolari": "4_19_196_273",
    "inari": "4_19_197_148",
    "sodankylä": "4_19_197_758",
    "kemi": "4_19_192_240",
    "tornio": "4_19_192_851",
    "kemijärvi": "4_19_194_***",
    "muonio": "4_19_196_498",
    "enontekiö": "4_19_196_047",
    "utsjoki": "4_19_197_***",
    "salla": "4_19_194_732",
    "ranua": "4_19_***_***",
    "pello": "4_19_193_***",
    "posio": "4_19_194_***",
    "pelkosenniemi": "4_19_194_583",
    "savukoski": "4_19_194_***",
    "tervola": "4_19_192_***",
    "keminmaa": "4_19_192_***",
    "simo": "4_19_192_***",
    "ylitornio": "4_19_193_***",
    "lapland": "4_19_***_***",
}
CODES: Final = sorted(set(MUNICIPALITIES.values()))


def _query(contents: list[str], countries: list[str] | None = None) -> dict[str, Any]:
    picks: list[tuple[str, str, list[str]]] = [(REGION, "item", CODES)]
    if countries:
        picks.append((COUNTRY, "item", countries))
    picks += [(MONTH, "top", [str(MONTHS)]), (CONTENTS, "item", contents)]
    return {
        "query": [{"code": code, "selection": {"filter": how, "values": values}} for code, how, values in picks],
        "response": {"format": "json-stat2"},
    }


NIGHTS_QUERY: Final = _query([NIGHTS], ["SS", "UL"])  # SS all guests, UL from abroad
ROOMS_QUERY: Final = _query([OCCUPANCY, PRICE])

type Period = tuple[int, int]
type Nights = dict[str, dict[Period, tuple[int | None, int | None]]]
type Rooms = dict[str, dict[Period, tuple[float | None, float | None]]]


def _plain(name: str) -> str:
    return "".join(ch for ch in unicodedata.normalize("NFKD", name.strip().casefold()) if not unicodedata.combining(ch))


LOOKUP: Final = {_plain(name): code for name, code in MUNICIPALITIES.items()}


def code_for(municipality: object) -> str | None:
    """The table's code for a municipality's name, any case, with or without its dots ("kittila" too)."""
    return LOOKUP.get(_plain(municipality[:40])) if isinstance(municipality, str) else None


def _period(code: str) -> Period | None:
    m = PERIOD.fullmatch(code)
    return (int(m.group(1)), int(m.group(2))) if m else None


def _number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return float(value)


def _count(value: object) -> int | None:
    n = _number(value)
    return int(n) if n is not None and n.is_integer() and 0 <= n <= MAX_NIGHTS else None


def _share(value: object) -> float | None:
    n = _number(value)
    return round(n / 100, 3) if n is not None and 0 <= n <= 100 else None


def _price(value: object) -> float | None:
    n = _number(value)
    return round(n, 2) if n is not None and 0 < n <= MAX_PRICE else None


def _axis(dim: object) -> list[str] | None:
    category = dim.get("category") if isinstance(dim, dict) else None
    index = category.get("index") if isinstance(category, dict) else None
    if isinstance(index, list) and all(isinstance(c, str) for c in index):
        return list(index)
    if isinstance(index, dict) and all(isinstance(p, int) and not isinstance(p, bool) for p in index.values()):
        ordered = sorted(index.items(), key=lambda kv: kv[1])
        if [p for _, p in ordered] == list(range(len(ordered))):
            return [str(c) for c, _ in ordered]
    return None


def cells(raw: object, names: tuple[str, ...]) -> dict[tuple[str, ...], object]:
    """A JSON-stat 2.0 dataset as {(one code per dimension, in the order of `names`): value}. The codes' order comes
    from each dimension's own index (PxWeb answers in the table's order, not the asked one). {} when it is not a
    dataset of exactly those dimensions."""
    if not isinstance(raw, dict):
        return {}
    ids, sizes, dims, values = raw.get("id"), raw.get("size"), raw.get("dimension"), raw.get("value")
    if not (isinstance(ids, list) and isinstance(sizes, list) and isinstance(dims, dict) and isinstance(values, list)):
        return {}
    if sorted(map(str, ids)) != sorted(names) or len(ids) != len(names) or len(sizes) != len(ids):
        return {}
    axes = [_axis(dims.get(name)) for name in ids]
    if any(a is None for a in axes) or [len(a or []) for a in axes] != sizes or math.prod(sizes) != len(values) or len(values) > MAX_CELLS:
        return {}
    order = [ids.index(name) for name in names]
    return {tuple(key[i] for i in order): v for key, v in zip(itertools.product(*(a or [] for a in axes)), values, strict=True)}


def nights_view(raw: object) -> Nights:
    """Table 116n as {area code: {(year, month): (nights, foreign nights)}}, oldest first; a held-back or odd value is
    None."""
    found: dict[str, dict[Period, dict[str, int | None]]] = {}
    for (area, who, period, what), value in cells(raw, (REGION, COUNTRY, MONTH, CONTENTS)).items():
        when = _period(period)
        if what == NIGHTS and who in ("SS", "UL") and when is not None:
            found.setdefault(area, {}).setdefault(when, {})[who] = _count(value)
    return {area: {p: (v.get("SS"), v.get("UL")) for p, v in sorted(series.items())} for area, series in found.items()}


def rooms_view(raw: object) -> Rooms:
    """Table 116x as {area code: {(year, month): (room occupancy 0..1, average room price in euros)}}, oldest first;
    a held-back or odd value is None."""
    found: dict[str, dict[Period, dict[str, float | None]]] = {}
    for (area, period, what), value in cells(raw, (REGION, MONTH, CONTENTS)).items():
        when = _period(period)
        if when is not None and what in (OCCUPANCY, PRICE):
            found.setdefault(area, {}).setdefault(when, {})[what] = _share(value) if what == OCCUPANCY else _price(value)
    return {area: {p: (v.get(OCCUPANCY), v.get(PRICE)) for p, v in sorted(series.items())} for area, series in found.items()}


def month_view(nights: Nights, rooms: Rooms, code: str, month: int) -> dict[str, Any] | None:
    """One area's `month` in the latest year that has its nights, against the year before, and its latest 12 months
    with nights for a chart. None when the area or that month has no nights."""
    series = nights.get(code) or {}
    known = [(p, n) for p, (n, _) in sorted(series.items()) if n is not None]
    same = [p for p, _ in known if p[1] == month]
    if not same or code not in AREAS:
        return None
    year = same[-1][0]
    total, foreign = series[(year, month)]
    before = series.get((year - 1, month), (None, None))[0]
    occupancy, price = (rooms.get(code) or {}).get((year, month), (None, None))
    last = known[-12:]
    name, area = AREAS[code]
    return {
        "municipality": name,
        "area": area,
        "month": month,
        "year": year,
        "nights": total,
        "nightsYearBefore": before,
        "foreignShare": round(foreign / total, 3) if total and foreign is not None and foreign <= total else None,
        "occupancy": occupancy,
        "price": price,
        "byMonth": [{"year": y, "month": m, "nights": n} for (y, m), n in last],
        "busiest": max(last, key=lambda pn: pn[1])[0][1],
        "source": STATS_SOURCE,
    }


def _month(month: object) -> int | None:
    return month if isinstance(month, int) and not isinstance(month, bool) and 1 <= month <= 12 else None


class Busy(Protocol):
    async def month(self, municipality: str, month: int) -> dict[str, Any] | None: ...


class StatFin:
    """Both tables over HTTP for every area at once, one shared answer for 24 hours. One fetch at a time: an ask waits
    for it at most `timeout`, the fetch itself goes on up to `fill_timeout`."""

    def __init__(
        self, *, timeout: float = 10.0, transport: httpx.AsyncBaseTransport | None = None, fill_timeout: float = FILL_TIMEOUT
    ) -> None:
        self.timeout = timeout
        self.fill_timeout = max(timeout, fill_timeout)
        headers = {"accept": "application/json", "accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[tuple[Nights, Rooms]] = Cache(seconds=24 * 3600, size=2)
        self._last: tuple[Nights, Rooms] | None = None  # the last whole answer, for when the site stalls
        self._fill: asyncio.Task[tuple[Nights, Rooms] | None] | None = None

    async def aclose(self) -> None:
        if self._fill and not self._fill.done():
            self._fill.cancel()
            await asyncio.gather(self._fill, return_exceptions=True)
        await self._client.aclose()

    async def month(self, municipality: str, month: int) -> dict[str, Any] | None:
        code, asked = code_for(municipality), _month(month)
        if code is None or asked is None:
            return None
        tables = await self._tables()
        return month_view(*tables, code, asked) if tables else None

    async def _tables(self) -> tuple[Nights, Rooms] | None:
        found, hit = self._cache.get("lapland")
        if found and hit is not None:
            return hit
        if self._fill is None or self._fill.done():
            self._fill = asyncio.create_task(self._fetch())
        try:
            async with asyncio.timeout(self.timeout):
                return await asyncio.shield(self._fill)
        except TimeoutError:
            return self._last  # the fetch goes on and fills the cache when it lands

    async def _fetch(self) -> tuple[Nights, Rooms] | None:
        nights, rooms = await asyncio.gather(
            self._post("nights", NIGHTS_URL, NIGHTS_QUERY, nights_view), self._post("rooms", ROOMS_URL, ROOMS_QUERY, rooms_view)
        )
        if not nights:
            return self._last
        if not rooms:  # nights without occupancy is not kept: the next ask tries again
            return self._last or (nights, {})
        self._last = (nights, rooms)
        self._cache.put("lapland", self._last)
        return self._last

    async def _post[T](self, what: str, url: str, query: dict[str, Any], view: Callable[[object], T]) -> T | None:
        started, outcome, out = time.monotonic(), "ok", None
        try:
            async with asyncio.timeout(self.fill_timeout):
                resp = await self._client.post(url, json=query, timeout=self.fill_timeout)
            if resp.status_code != 200:
                outcome = f"HTTP {resp.status_code}"
            elif len(resp.content) > MAX_BODY:
                outcome = "too big"
            else:
                parsed = view(resp.json())
                out, outcome = (parsed, "ok") if parsed else (None, "unreadable")
        except (httpx.HTTPError, TimeoutError, ValueError) as e:
            outcome = type(e).__name__
        except asyncio.CancelledError:
            outcome = "cancelled"
            raise
        finally:
            emit("live.call", {"service": "statfin", "tool": what, "ms": round((time.monotonic() - started) * 1000), "outcome": outcome})
        return out


# The real numbers read on 4 Dec 2026 (the 24 months 2024M11 to 2026M10) for Rovaniemi, Kittilä and all of Lapland,
# for the preview and tests. Other places have no fake answer.
FAKE_FIRST: Final = (2024, 11)
FAKE_NIGHTS: Final[dict[str, tuple[list[int], list[int]]]] = {
    "4_19_191_698": (
        [100188, 157293, 120286, 115827, 101807, 30921, 22055, 36800, 55406, 48654, 44689, 62126]
        + [98168, 166865, 127525, 121666, 93081, 32800, 23229, 49462, 51225, 47048, 48043, 62629],
        [80258, 146686, 107743, 103944, 87146, 16561, 7240, 17263, 25197, 24235, 19772, 38856]
        + [82862, 158368, 116691, 112295, 78369, 17427, 8543, 28028, 22877, 23936, 23725, 39789],
    ),
    "4_19_196_261": (
        [34870, 103846, 72600, 79354, 75375, 48794, 7508, 17561, 24483, 17821, 28077, 22430]
        + [36662, 105421, 74424, 77989, 71376, 43265, 7326, 14248, 22655, 18887, 27683, 23064],
        [19853, 91383, 60970, 68196, 48153, 13928, 2172, 5741, 7058, 6518, 4831, 8411]
        + [24571, 96062, 62915, 65572, 46340, 13160, 2135, 4892, 6615, 6242, 4468, 7356],
    ),
    "4_19_***_***": (
        [225318, 595565, 432853, 469488, 434829, 200961, 64868, 171005, 255071, 191936, 222729, 149009]
        + [225205, 622449, 445080, 487405, 434556, 188157, 63402, 173021, 249837, 185246, 215686, 145604],
        [158618, 522046, 367537, 381440, 288680, 51469, 16359, 48737, 73664, 62883, 48261, 67941]
        + [164743, 554530, 372705, 399832, 281133, 53101, 17323, 58595, 69853, 61114, 55312, 67763],
    ),
}
FAKE_ROOMS: Final[dict[str, tuple[list[float], list[float]]]] = {
    "4_19_191_698": (
        [80.8, 96.5, 85, 91.8, 78.4, 38.5, 35.1, 41.3, 49.5, 45.9, 51.3, 56.2]
        + [76.2, 91.9, 84.4, 92.6, 69.6, 33, 37.5, 59.2, 45.3, 43.7, 51.1, 50],
        [228.31, 409.68, 318.14, 303.75, 261.18, 119.4, 104.93, 103.59, 93.02, 100.61, 109.89, 131.49]
        + [260.98, 483.29, 355.46, 326.54, 264.21, 136.08, 103.95, 104.93, 97.18, 104.13, 116.17, 129.46],
    ),
    "4_19_196_261": (
        [38.6, 87.6, 73.5, 84.5, 75.5, 49.9, 12.5, 26.2, 31.2, 27, 39.5, 27.7]
        + [39.4, 85.2, 76.4, 85.9, 76, 51.6, 11.3, 22.4, 29.6, 27.3, 38.8, 26.2],
        [178.46, 251.71, 229.16, 259.25, 252.12, 174.5, 89.75, 81.73, 81.55, 76.18, 109.3, 119.39]
        + [177.99, 292.76, 255.88, 273.86, 260.71, 168.95, 90.25, 85.19, 85.53, 79.9, 108.64, 116.59],
    ),
    "4_19_***_***": (
        [42.5, 77.3, 66.7, 77.6, 67, 37.8, 20, 34, 38.9, 34.9, 43.6, 30.7]
        + [38.8, 74.8, 64.7, 77.1, 64.3, 33.8, 21.5, 33.5, 36.3, 32.4, 40.8, 29.5],
        [192.15, 284.93, 234.81, 247.88, 225.47, 141.28, 102.93, 102.46, 99.89, 99.53, 129.44, 123.21]
        + [209.11, 312.58, 251.24, 256.12, 224.1, 148.45, 101.96, 99.91, 101.84, 99.05, 117.84, 125.72],
    ),
}


def _periods(first: Period, n: int) -> list[Period]:
    return [(first[0] + (first[1] - 1 + i) // 12, (first[1] - 1 + i) % 12 + 1) for i in range(n)]


def _fake() -> tuple[Nights, Rooms]:
    nights: Nights = {
        code: {p: (_count(t), _count(f)) for p, t, f in zip(_periods(FAKE_FIRST, len(ts)), ts, fs, strict=True)}
        for code, (ts, fs) in FAKE_NIGHTS.items()
    }
    rooms: Rooms = {
        code: {p: (_share(o), _price(c)) for p, o, c in zip(_periods(FAKE_FIRST, len(os)), os, cs, strict=True)}
        for code, (os, cs) in FAKE_ROOMS.items()
    }
    return nights, rooms


class FakeBusy:
    """FAKE_NIGHTS and FAKE_ROOMS, read like the live answer."""

    def __init__(self) -> None:
        self._tables = _fake()

    async def month(self, municipality: str, month: int) -> dict[str, Any] | None:
        code, asked = code_for(municipality), _month(month)
        return month_view(*self._tables, code, asked) if code is not None and asked is not None else None
