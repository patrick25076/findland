"""Upcoming events in Rovaniemi, from Visit Rovaniemi's own event listing (https://www.visitrovaniemi.fi/see-do/events/).
The site's WordPress REST route (/wp-json/wp/v2/event) carries titles and links only: its `acf` is empty and its `meta`
holds nothing but `_acf_changed`. An event's dates and place are only on the rendered pages, as `<time datetime>` and
the location line of each card on the listing, so this reads the listing, filtered to the asked days by the site itself.
Rules (the site has no open licence): only facts and a link are kept, the event's name, its dates, the place's name and
the event's own page on visitrovaniemi.fi. Descriptions, excerpts and pictures are never read, nothing is written to
disk. Everything from the site is untrusted: entities decoded, tags and control characters dropped, lengths capped,
links checked. At most 3 pages per window, one after another, within one `timeout`, kept an hour. One log line per
outside call. Fail-soft: a broken first page is `None`, never an error.
"""

import asyncio
import re
import time
import unicodedata
from collections.abc import Iterable, Mapping
from datetime import date, timedelta
from html.parser import HTMLParser
from typing import Any, Final, Protocol

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit

EVENTS_SOURCE: Final = {
    "name": "Visit Rovaniemi",
    "url": "https://www.visitrovaniemi.fi/",
    "licence": "Event names, dates and links only. Text and photos belong to Visit Rovaniemi.",
}
LISTING_URL: Final = "https://www.visitrovaniemi.fi/see-do/events/"
PAGE_SIZE: Final = 12  # cards on one listing page
PAGES: Final = 3  # at most this many pages per window
CRAWL_DELAY: Final = 5.0  # seconds between pages: the site's robots.txt asks for Crawl-delay 5
SHOWN: Final = 12
MAX_DAYS: Final = 31
MAX_BODY: Final = 2_000_000
NAME_MAX: Final = 120
PLACE_MAX: Final = 80
URL_OK: Final = re.compile(r"https://(?:www\.)?visitrovaniemi\.fi/[A-Za-z0-9._~%/+-]{0,250}")
WHEN: Final = re.compile(r"([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[T ]([0-9]{2}):([0-9]{2}))?")
TOTAL: Final = re.compile(r"[0-9]{1,5}")


def clean(text: str, limit: int) -> str:
    """Untrusted page text as one plain line: control and format characters dropped, spaces collapsed, cut to `limit`."""
    kept = "".join(" " if ch.isspace() else ch for ch in text if ch.isspace() or not unicodedata.category(ch).startswith("C"))
    line = " ".join(kept.split())
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


def when(value: object) -> tuple[date, str] | None:
    """A `<time datetime>` value as its day and "YYYY-MM-DD" (or "YYYY-MM-DDTHH:MM" when it has a clock time); None when
    it is not a real date."""
    m = WHEN.match(str(value or "").strip())
    if not m:
        return None
    try:
        day = date.fromisoformat(m.group(1))
    except ValueError:
        return None
    hh, mm = m.group(2), m.group(3)
    if hh is not None and mm is not None and int(hh) < 24 and int(mm) < 60:
        return day, f"{m.group(1)}T{hh}:{mm}"
    return day, m.group(1)


class _Listing(HTMLParser):
    """The cards of one listing page: each card's link, heading, location line and `<time datetime>` values, plus the
    listing's own count. Everything else on the page (descriptions, pictures, menus) is passed over."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.cards: list[dict[str, Any]] = []
        self.total = ""
        self._card: dict[str, Any] | None = None
        self._links = 0  # <a> depth inside the open card
        self._field: str | None = None  # the text being read: "name", "place" or "total"
        self._tag = ""
        self._depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = dict(attrs)
        classes = (a.get("class") or "").split()
        if self._field is not None and tag == self._tag:
            self._depth += 1
        if tag == "a":
            if self._card is not None:
                self._links += 1
            elif "js-link-collection-link" in classes and len(self.cards) < 100:
                self._card, self._links = {"href": a.get("href") or "", "name": [], "place": [], "times": []}, 1
            return
        if self._field is None and tag == "span" and "js-total-results" in classes:
            self._read("total", tag)
        if self._card is None:
            return
        if tag == "time":
            self._card["times"].append(a.get("datetime"))
        elif self._field is None and tag == "h3":
            self._read("name", tag)
        elif self._field is None and tag == "div" and "post__meta__location" in classes:
            self._read("place", tag)

    def _read(self, field: str, tag: str) -> None:
        self._field, self._tag, self._depth = field, tag, 1

    def handle_endtag(self, tag: str) -> None:
        if self._field is not None and tag == self._tag:
            self._depth -= 1
            if self._depth == 0:
                self._field = None
        if tag == "a" and self._card is not None:
            self._links -= 1
            if self._links == 0:
                self.cards.append(self._card)
                self._card, self._field = None, None  # a card's text never runs past its link

    def handle_data(self, data: str) -> None:
        if self._field == "total":
            self.total += data[:20]
        elif self._field is not None and self._card is not None and len(self._card[self._field]) < 50:
            self._card[self._field].append(data[:500])


def card_view(card: Mapping[str, Any]) -> dict[str, Any] | None:
    """One card as name, start, end, place and link; None without a real date, a name or a link on visitrovaniemi.fi."""
    url = str(card.get("href") or "").strip()
    name = clean("".join(card.get("name") or []), NAME_MAX)
    times = [t for t in (when(v) for v in card.get("times") or []) if t]
    if not URL_OK.fullmatch(url) or not name or not times:
        return None
    start, end = times[0][1], times[-1][1]
    place = clean("".join(card.get("place") or []), PLACE_MAX)
    return {"name": name, "start": start, "end": end if end > start else None, "place": place or None, "url": url}


def events_view(raw: object) -> dict[str, Any]:
    """One listing page as {"events": [...], "total": n}: the cards with a real date and a link on visitrovaniemi.fi, in
    the page's order, and how many events the listing says the whole window has (None when the page does not say)."""
    if not isinstance(raw, str):
        return {"events": [], "total": None}
    parser = _Listing()
    parser.feed(raw)
    parser.close()
    events, seen = [], set()
    for card in parser.cards:
        e = card_view(card)
        if e and e["url"] not in seen:
            seen.add(e["url"])
            events.append(e)
    total = parser.total.strip()
    return {"events": events, "total": int(total) if TOTAL.fullmatch(total) else None}


def window(events: Iterable[Mapping[str, Any]], start: date, days: int = 14, query: str | None = None) -> dict[str, Any]:
    """The events on in [start, start + days), at most 12: the ones that begin in those days soonest first, then the
    ones already running when they open, closing soonest first. `query` keeps names holding every word of it, any case.
    "to" is the last day included."""
    days = max(1, min(int(days), MAX_DAYS))
    last = start + timedelta(days=days - 1)
    words = [w.casefold() for w in (query or "")[:100].split()][:6]
    picked: list[tuple[tuple[int, str, str], dict[str, Any]]] = []
    for e in events:
        first, until = when(e.get("start")), when(e.get("end") or e.get("start"))
        if first is None or until is None or first[0] > last or until[0] < start:
            continue
        name = str(e.get("name") or "")
        if not all(w in name.casefold() for w in words):
            continue
        key = (0, first[1], name) if first[0] >= start else (1, until[1], name)
        picked.append((key, {k: e.get(k) for k in ("name", "start", "end", "place", "url")}))
    picked.sort(key=lambda p: p[0])
    return {"events": [e for _, e in picked[:SHOWN]], "from": start.isoformat(), "to": last.isoformat(), "source": EVENTS_SOURCE}


class Events(Protocol):
    async def upcoming(self, start: date, days: int = 14, query: str | None = None) -> dict[str, Any] | None: ...


class VisitRovaniemi:
    """The listing over HTTP, for the asked days: up to 3 pages one after another, the whole list kept an hour; the
    days and the words are then picked here."""

    def __init__(self, *, timeout: float = 20.0, transport: httpx.AsyncBaseTransport | None = None, delay: float = CRAWL_DELAY) -> None:
        self.delay = delay
        self.timeout = timeout
        headers = {"accept": "text/html", "accept-encoding": "gzip", "user-agent": "findland-mcp/0.1"}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._cache: Cache[list[dict[str, Any]]] = Cache(seconds=6 * 3600, size=32)  # a calendar moves slowly: read it rarely

    async def aclose(self) -> None:
        await self._client.aclose()

    async def upcoming(self, start: date, days: int = 14, query: str | None = None) -> dict[str, Any] | None:
        days = max(1, min(int(days), MAX_DAYS))
        last = start + timedelta(days=days - 1)
        key = f"{start.isoformat()}/{last.isoformat()}"
        found, hit = self._cache.get(key)
        if found and hit is not None:
            return window(hit, start, days, query)
        listed = await self._listing(start, last)
        if listed is None:
            return None
        events, whole = listed
        if whole:  # a list cut short by a failed page is not kept: the next ask tries again
            self._cache.put(key, events)
        return window(events, start, days, query)

    async def _listing(self, first: date, last: date) -> tuple[list[dict[str, Any]], bool] | None:
        """The listing's events for [first, last] and whether every page needed was read; None when the first page fails."""
        params = {"pt": "event", "start-date": first.strftime("%d.%m.%Y"), "end-date": last.strftime("%d.%m.%Y")}
        deadline = time.monotonic() + self.timeout
        found: dict[str, dict[str, Any]] = {}
        for page in range(1, PAGES + 1):
            if page > 1:
                if deadline - time.monotonic() < self.delay + 1:
                    return list(found.values()), False
                await asyncio.sleep(self.delay)
            view = await self._get(page, params if page == 1 else {**params, "override-page": str(page)}, deadline)
            if view is None:
                return None if page == 1 else (list(found.values()), False)
            for e in view["events"]:
                found.setdefault(e["url"], e)
            if view["total"] is None or page * PAGE_SIZE >= view["total"]:
                break
        return list(found.values()), True

    async def _get(self, page: int, params: Mapping[str, str], deadline: float) -> dict[str, Any] | None:
        started, outcome, out = time.monotonic(), "ok", None
        budget = max(0.1, deadline - started)
        try:
            async with asyncio.timeout(budget):
                resp = await self._client.get(LISTING_URL, params=dict(params), timeout=budget)
            if resp.status_code != 200:
                outcome = f"HTTP {resp.status_code}"
            elif len(resp.content) > MAX_BODY:
                outcome = "too big"
            else:
                view = events_view(resp.text)
                if view["total"] is None and not view["events"]:
                    outcome = "unreadable"
                else:
                    out = view
        except (httpx.HTTPError, TimeoutError, ValueError) as e:
            outcome = type(e).__name__
        finally:
            emit(
                "live.call",
                {
                    "service": "visitrovaniemi",
                    "tool": "events",
                    "page": page,
                    "ms": round((time.monotonic() - started) * 1000),
                    "outcome": outcome,
                },
            )
        return out


# A fixed December, for the preview and tests: made-up events at real places, every link the site's own listing.
FAKE_EVENTS: Final[list[dict[str, Any]]] = [
    {"name": "Northern lights photography exhibition", "start": "2026-11-14", "end": "2027-01-31", "place": "Arktikum", "url": LISTING_URL},
    {"name": "Christmas market", "start": "2026-12-05", "end": "2026-12-20", "place": "Lordi's Square", "url": LISTING_URL},
    {"name": "Independence Day concert", "start": "2026-12-06T18:00", "end": None, "place": "Korundi House of Culture", "url": LISTING_URL},
    {"name": "Ice hockey home game", "start": "2026-12-08T18:30", "end": None, "place": "Lappi Areena", "url": LISTING_URL},
    {"name": "Christmas carols sing-along", "start": "2026-12-10T18:00", "end": None, "place": "Rovaniemi church", "url": LISTING_URL},
    {
        "name": "Chamber orchestra Christmas concert",
        "start": "2026-12-12T19:00",
        "end": None,
        "place": "Korundi House of Culture",
        "url": LISTING_URL,
    },
    {"name": "Lucia procession", "start": "2026-12-13T17:00", "end": None, "place": "Rovaniemi church", "url": LISTING_URL},
    {"name": "Reindeer racing on the river ice", "start": "2027-03-28", "end": None, "place": None, "url": LISTING_URL},
]


class FakeEvents:
    """FAKE_EVENTS, picked like the live answer."""

    async def upcoming(self, start: date, days: int = 14, query: str | None = None) -> dict[str, Any] | None:
        return window(FAKE_EVENTS, start, days, query)
