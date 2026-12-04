"""One card for many answers. A board is a small, fixed shape the card knows how to draw: a title, an optional
big number, tags, a small line chart, a map of numbered points, a list of rows (each with an optional link and
photo), a note and the sources. Each source fills only what it has. `auto_board` builds one from any answer that
holds a list of named things, so a tool the FindLand app adds later gets a card without new code here."""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping
from datetime import date, datetime, timedelta
from typing import Any, Final

from findland_mcp.views import line

ROWS: Final = 10
POINTS: Final = 10
NAME_KEYS: Final = ("name", "title", "business", "label", "offer", "headline")
SUB_KEYS: Final = ("kind", "type", "category", "when", "date", "start", "town", "place")
URL_KEYS: Final = ("url", "website", "bookingUrl", "sourceUrl", "link", "page")
PRICE_KEYS: Final = ("priceAdultEur", "price", "fromPrice", "pricePerPerson", "total")
KM_KEYS: Final = ("km", "distanceKm")
SKIP_LISTS: Final = ("sources", "missing", "notYet")  # lists that are about the answer, not the answer
PHOTO_HOSTS: Final = ("https://upload.wikimedia.org/",)
TAIL: Final = " ,;:-–(/·"  # left off the end of a shortened text before its "…"


def clip(value: object, limit: int = 160) -> str:
    """Outside text as one plain line of at most `limit` characters (views.line). A longer one ends with "…" after its
    last whole word; one long word is cut where it must be."""
    flat = line(value, 1 << 30)
    if len(flat) <= limit:
        return flat
    cut = flat[: limit - 1]
    space = cut.rfind(" ")
    if space >= limit // 2 and not flat[limit - 1].isspace():
        cut = cut[:space]
    return cut.rstrip(TAIL) + "…"


def https(value: object) -> str | None:
    text = clip(value, 500)
    return text if text.startswith("https://") and not re.search(r"\s", text) else None


def number(value: object) -> float | None:
    return float(value) if isinstance(value, int | float) and not isinstance(value, bool) else None


def point(item: Mapping[str, Any]) -> tuple[float, float] | None:
    lat, lng = number(item.get("lat", item.get("latitude"))), number(item.get("lng", item.get("longitude")))
    return (lat, lng) if lat is not None and lng is not None and -90 <= lat <= 90 and -180 <= lng <= 180 else None


def photo_of(value: object) -> dict[str, str] | None:
    """A photo only from an allowed host and only with its credit: the card never shows an uncredited picture."""
    if not isinstance(value, Mapping):
        return None
    url, credit = https(value.get("url")), clip(value.get("author"), 80)
    licence = clip(value.get("licence"), 40)
    if url is None or not url.startswith(PHOTO_HOSTS) or not credit or not licence:
        return None
    return {"url": url, "credit": f"{credit}, {licence}", "page": https(value.get("page")) or url}


def board(
    title: str,
    *,
    place: str = "Rovaniemi",
    what: str | None = None,
    big: tuple[str, str] | None = None,
    chips: list[str] | None = None,
    spark: tuple[list[float], str, str] | None = None,
    rows: list[dict[str, Any]] | None = None,
    note: str | None = None,
    sources: list[Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    out_rows = [r for r in rows or [] if r.get("title")][:ROWS]
    points = [
        {"n": r["n"], "lat": r["lat"], "lng": r["lng"], "name": r["title"]}
        for r in out_rows
        if r.get("n") is not None and r.get("lat") is not None
    ][:POINTS]
    return {
        "title": clip(title, 60),
        "place": clip(place, 60),
        "what": clip(what, 160) or None,
        "big": {"value": clip(big[0], 24), "label": clip(big[1], 60)} if big and big[0] else None,
        "chips": [clip(c, 40) for c in chips or [] if clip(c, 40)][:6],
        "spark": {"values": spark[0][-48:], "from": clip(spark[1], 24), "to": clip(spark[2], 24)} if spark and len(spark[0]) >= 2 else None,
        "points": points,
        "rows": out_rows,
        "note": clip(note, 240) or None,
        "sources": [
            {"name": clip(s.get("name"), 60), "url": u, "licence": clip(s.get("licence"), 120)}
            for s in sources or []
            if (u := https(s.get("url"))) and clip(s.get("name"), 60)
        ][:4],
    }


def row(
    title: object,
    *,
    sub: object = None,
    right: object = None,
    url: object = None,
    n: int | None = None,
    at: tuple[float, float] | None = None,
    photo: object = None,
) -> dict[str, Any]:
    return {
        "n": n if at else None,
        "title": clip(title, 90),
        "sub": clip(sub, 140) or None,
        "right": clip(right, 30) or None,
        "url": https(url),
        "lat": at[0] if at else None,
        "lng": at[1] if at else None,
        "photo": photo_of(photo),
    }


def short_day(value: object) -> str:
    """2026-12-12 -> Sat 12 Dec; 2026-12-12T18:00 -> Sat 12 Dec 18:00."""
    text = clip(value, 25)
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?", text)
    if not m:
        return text
    try:
        d = date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return text
    day = d.strftime("%a %-d %b")
    return f"{day} {m.group(4)}:{m.group(5)}" if m.group(4) else day


def minutes_between(start: object, end: object) -> int:
    """Minutes from HH:MM to HH:MM, past midnight too; 0 when either is unreadable."""
    a, b = re.match(r"^(\d{1,2}):(\d{2})$", clip(start, 5)), re.match(r"^(\d{1,2}):(\d{2})$", clip(end, 5))
    if not a or not b:
        return 0
    return (int(b.group(1)) * 60 + int(b.group(2)) - int(a.group(1)) * 60 - int(a.group(2))) % (24 * 60)


# ---------- one builder per source ----------


def events_board(d: Mapping[str, Any]) -> dict[str, Any]:
    events = [e for e in d.get("events") or [] if isinstance(e, Mapping)]
    rows = []
    for e in events:
        start, end = short_day(e.get("start")), short_day(e.get("end")) if e.get("end") else ""
        when = start if not end or end == start else f"{start} to {end}"
        rows.append(row(e.get("name"), sub=" · ".join(x for x in (when, clip(e.get("place"), 80)) if x), url=e.get("url")))
    span = f"{short_day(d.get('from'))} to {short_day(d.get('to'))}" if d.get("from") and d.get("to") else None
    return board(
        "What's on",
        what=span,
        big=(str(len(events)), "events" if len(events) != 1 else "event") if events else None,
        rows=rows,
        note=None if events else "Nothing listed for those days.",
        sources=[d.get("source") or {}],
    )


def events_page_board(place: str, page: Mapping[str, Any]) -> dict[str, Any]:
    """A town whose calendar FindLand does not read: one row, a link to the town's own events page."""
    return board(
        "What's on",
        place=place,
        rows=[row(page.get("name"), sub=f"Events in and around {clip(place, 40)}", url=page.get("url"))],
        note="FindLand reads only Visit Rovaniemi's calendar for now.",
        sources=[page],
    )


def sights_board(d: Mapping[str, Any], near: str) -> dict[str, Any]:
    sights = [s for s in d.get("sights") or [] if isinstance(s, Mapping)]
    rows = []
    for i, s in enumerate(sights, 1):
        km = number(s.get("km"))
        rows.append(
            row(
                s.get("name"),
                sub=clip(s.get("kind"), 60).capitalize() or None,
                right=f"{km:.1f} km" if km is not None else None,
                url=s.get("wikipedia") or s.get("wikidata"),
                n=i,
                at=point(s),
                photo=s.get("photo"),
            )
        )
    return board(
        "Sights nearby", place=near, rows=rows, note=None if sights else "Nothing listed this close.", sources=[d.get("source") or {}]
    )


def nature_board(d: Mapping[str, Any], place: str = "Rovaniemi") -> dict[str, Any]:
    areas = [a for a in d.get("areas") or [] if isinstance(a, Mapping)]
    rows = []
    for i, a in enumerate(areas, 1):
        km, ha = number(a.get("km")), number(a.get("hectares"))
        size = f"{round(ha / 100):,} km²" if ha and ha >= 100 else None
        kind = clip(a.get("kind"), 40).capitalize()
        rows.append(
            row(
                a.get("name"),
                sub=" · ".join(x for x in (kind, size or "") if x),
                right=f"{round(km)} km" if km is not None else None,
                n=i,
                at=point(a),
            )
        )
    parks = sum(1 for a in areas if a.get("kind") == "national park")
    return board(
        "National parks and reserves",
        place=clip(place, 40) or "Rovaniemi",
        what=f"Protected nature within reach of {clip(place, 40) or 'Rovaniemi'}, nearest first.",
        chips=[f"{parks} national park{'s' if parks != 1 else ''}"] if parks else None,
        rows=rows,
        sources=[d.get("source") or {}],
    )


def ride(g: Mapping[str, Any]) -> str:
    """ "bus 8", "rail IC 27", "bus (OnniBus)": the mode, then the line, or the operator when there is no line."""
    mode = {"RAIL": "train", "COACH": "coach"}.get(clip(g.get("mode"), 10), clip(g.get("mode"), 10).lower())
    name = clip(g.get("line"), 10)
    who = clip(g.get("operator"), 40)
    return f"{mode} {name}".strip() if name else f"{mode} ({who})" if who else mode


def arrival_day(t: Mapping[str, Any]) -> str:
    """The day a trip arrives, YYYY-MM-DD, from its leaving day, leaving time and minutes; "" when unknown."""
    day, leave, minutes = clip(t.get("day"), 10), clip(t.get("leave"), 5), number(t.get("minutes"))
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", day) or not re.match(r"^\d{1,2}:\d{2}$", leave) or minutes is None:
        return ""
    try:
        start = datetime.fromisoformat(f"{day}T{leave.zfill(5)}")
    except ValueError:
        return ""
    return (start + timedelta(minutes=minutes)).date().isoformat()


def transit_board(d: Mapping[str, Any], title: str = "By bus", links: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """The trips as rows, then `links` (rows from `row`, e.g. an airport's own page on buses and taxis)."""
    trips = [t for t in d.get("trips") or [] if isinstance(t, Mapping)]
    today = clip(d.get("today"), 10)
    rows = []
    for t in trips:
        legs = [g for g in t.get("legs") or [] if isinstance(g, Mapping)]
        rides = [ride(g) for g in legs if g.get("mode") != "WALK"]
        walks = [g for g in legs if g.get("mode") == "WALK"]
        walked = sum(minutes_between(g.get("leave"), g.get("arrive")) for g in walks)
        how = " then ".join(rides) or "walk"
        first = next((g for g in legs if g.get("mode") != "WALK"), None)
        sub = f"{how} from {clip(first.get('from'), 60)}" if first else how
        if walked > 15:
            sub += f" · {walked} min on foot"
        elif walks and rides:
            sub += " · a short walk"
        minutes = number(t.get("minutes"))
        day = clip(t.get("day"), 10)
        on = f"{short_day(day)} " if day and today and day != today else ""  # a coach tomorrow says the day
        lands = arrival_day(t)
        late = f"{short_day(lands)} " if lands and lands != (day or today) else ""  # an overnight trip says the arrival day
        rows.append(
            row(
                f"{on}{clip(t.get('leave'), 5)} → {late}{clip(t.get('arrive'), 5)}",
                sub=sub,
                right=f"{round(minutes)} min" if minutes is not None else None,
            )
        )
    read = clip(d.get("readAt"), 40)
    at = (
        f" · read {read[11:16]}" if re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", read) else ""
    )  # Digitransit's terms: say when it was received
    return board(
        title,
        what=f"{clip(d.get('from'), 60)} to {clip(d.get('to'), 60)}{at}",
        rows=rows + (links or []),
        note=clip(d.get("note"), 200) or (None if trips else "No bus found for that time. A taxi is the other way."),
        sources=[d.get("source") or {}],
    )


def ice_board(d: Mapping[str, Any], place: str) -> dict[str, Any]:
    """Measured ice at the nearest stations. No big number: a thickness is a reading, never a promise of safe ice."""
    stations = [s for s in d.get("stations") or [] if isinstance(s, Mapping)]
    rows = []
    for i, s in enumerate(stations, 1):
        cm, km = number(s.get("cm")), number(s.get("km"))
        water = clip(s.get("water"), 60)
        name = clip(s.get("name"), 60)
        reading = "weak ice, not measurable" if cm == 0 else f"{round(cm)} cm" if cm is not None else ""
        rows.append(
            row(
                water if water and water.lower() not in name.lower() else name,
                sub=" · ".join(
                    x for x in (name if water and water.lower() not in name.lower() else "", f"measured {short_day(s.get('date'))}") if x
                ),
                right=" · ".join(x for x in (reading, f"{km:g} km" if km is not None else "") if x),
                n=i,
                at=point(s),
            )
        )
    return board(
        "Ice on lakes and rivers",
        place=clip(place, 40),
        what=f"The latest measured ice thickness near {clip(place, 40)}, nearest first.",
        rows=rows,
        note=clip(d.get("safety"), 300) or None,
        sources=[d.get("source") or {}],
    )


# Ski areas the map lists in Lapland's box that lie just south of the region (Kuusamo, Pudasjärvi, Taivalkoski).
SOUTH_OF_LAPLAND: Final = frozenset({"Ruka", "Iso-Syöte", "Pikku-Syöte", "Taivalvaara"})
MONTHS: Final = (
    "",
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)


def ski_board(d: Mapping[str, Any], place: str) -> dict[str, Any]:
    """Ski areas as mapped: km of downhill and lifts. No run counts (the map cuts runs into sections) and no
    openings (no resort publishes them openly)."""
    areas = [a for a in d.get("areas") or [] if isinstance(a, Mapping)]
    rows = []
    for i, a in enumerate(areas, 1):
        name = clip(a.get("name"), 60)
        down, lifts, km, nordic = number(a.get("downhillKm")), number(a.get("lifts")), number(a.get("km")), number(a.get("nordicKm"))
        sub = [f"{down:g} km of downhill runs" if down else "", f"{round(lifts)} lift{'s' if lifts != 1 else ''}" if lifts else ""]
        if nordic and nordic >= 5:
            sub.append(f"about {round(nordic)} km of ski trails")
        if name in SOUTH_OF_LAPLAND:
            sub.append("just south of Lapland")
        rows.append(
            row(
                name,
                sub=" · ".join(x for x in sub if x),
                right=f"{km:g} km" if km is not None else None,
                url=a.get("website"),
                n=i,
                at=point(a),
            )
        )
    return board(
        "Ski areas",
        place=clip(place, 40),
        what=f"Ski areas near {clip(place, 40)}, nearest first: the runs and lifts on the map.",
        rows=rows,
        note="The runs and lifts as mapped, not today's openings. The resort's own page says what is open today.",
        sources=[d.get("source") or {}],
    )


def busy_board(d: Mapping[str, Any]) -> dict[str, Any]:
    """How full a town is in a month: hotel nights, rooms, price, against the year before, and the year by month."""
    nights, before = number(d.get("nights")), number(d.get("nightsYearBefore"))
    occupancy, price, foreign = number(d.get("occupancy")), number(d.get("price")), number(d.get("foreignShare"))
    month = int(number(d.get("month")) or 0)
    when = f"{MONTHS[month] if 1 <= month <= 12 else ''} {clip(d.get('year'), 4)}".strip()
    chips = [
        f"{occupancy:.0%} of rooms full" if occupancy is not None else "",
        f"about €{price:.0f} a room a night" if price is not None else "",
        f"{foreign:.0%} from abroad" if foreign is not None else "",
        f"{(nights - before) / before:+.0%} on a year before" if nights and before else "",
    ]
    by = [x for x in d.get("byMonth") or [] if isinstance(x, Mapping) and number(x.get("nights")) is not None]
    spark = None
    if len(by) >= 2:
        first, last = by[0], by[-1]
        spark = (
            [float(number(x.get("nights")) or 0) for x in by],
            f"{MONTHS[int(first.get('month') or 0)][:3]} {first.get('year')}",
            f"{MONTHS[int(last.get('month') or 0)][:3]} {last.get('year')}",
        )
    area = clip(d.get("area"), 20)
    return board(
        "How busy",
        place=clip(d.get("municipality"), 60),
        what=f"Nights in hotels and other paid stays, {when}.",
        big=(f"{round(nights):,}", "nights") if nights else None,
        chips=[c for c in chips if c],
        spark=spark,
        note=None if area in ("", "municipality") else f"Published for {clip(d.get('municipality'), 60)}, not for the town alone.",
        sources=[d.get("source") or {}],
    )


def signals_board(d: Mapping[str, Any]) -> dict[str, Any]:
    """The FindLand app's town_signals: roads, weather warnings and the line 8 bus, one line per source."""
    air = d.get("airportWeather") if isinstance(d.get("airportWeather"), Mapping) else {}
    temp = number(air.get("tempC")) if air else None
    warnings = [w for w in d.get("weatherWarnings") or [] if isinstance(w, Mapping)]
    roads = d.get("roads") if isinstance(d.get("roads"), Mapping) else {}
    chips = [clip(w.get("headline"), 40) for w in warnings[:2]]
    for r in (roads.get("routes") or [])[:2] if roads else []:
        if isinstance(r, Mapping) and isinstance(r.get("now"), Mapping):
            chips.append(f"{clip(r.get('key'), 20).capitalize()} road: {clip(r['now'].get('word'), 20)}")
    rows, notes = [], []
    for x in d.get("lines") or []:  # "Town centre (Rovakatu): poor at 14:00. ..." -> the place, then what it says
        text = clip(x.get("line"), 300) if isinstance(x, Mapping) else ""
        head, sep, rest = text.partition(": ")
        if sep and len(head) <= 90:
            rows.append(row(head, sub=rest))
        elif text:
            notes.append(text)
    bus = d.get("buses") if isinstance(d.get("buses"), Mapping) else None
    if bus and bus.get("toVillage"):
        times = ", ".join(clip(t, 5) for t in list(bus.get("toVillage") or [])[:3])
        rows.insert(0, row(f"Bus {clip(bus.get('line'), 6)} to Santa Claus Village", sub=f"from {clip(bus.get('from'), 60)}", right=times))
    return board(
        "Roads and weather now",
        place=clip(d.get("place"), 40) or "Rovaniemi",
        what=clip(d.get("localTime"), 40) or None,
        big=(f"{temp:g}°", "at the airport") if temp is not None else None,
        chips=chips,
        rows=rows,
        note=notes[0] if notes else None,
        sources=[x for x in d.get("sources") or [] if isinstance(x, Mapping)],
    )


# The FindLand app's tools with a board of their own; any other app tool without a card gets auto_board.
BOARDS: Final[dict[str, Callable[[Mapping[str, Any]], dict[str, Any]]]] = {"town_signals": signals_board}


# ---------- any other answer ----------


def first_text(item: Mapping[str, Any], keys: tuple[str, ...], limit: int = 90) -> str:
    return next((t for k in keys if (t := clip(item.get(k), limit))), "")


def auto_board(title: str, data: Mapping[str, Any]) -> dict[str, Any] | None:
    """A board from an answer this connector has no card for: the first list of named things in it, as rows, with a
    price or distance on the right, a link when there is one, and a map when they have places. None when the
    answer holds no such list; then the plain sentence is the answer."""
    items: list[Mapping[str, Any]] = []
    for key, value in data.items():
        if key in SKIP_LISTS or not isinstance(value, list):
            continue
        named = [x for x in value if isinstance(x, Mapping) and first_text(x, NAME_KEYS)]
        if named:
            items = named
            break
    if not items:
        return None
    rows = []
    for i, x in enumerate(items, 1):
        price = next((p for k in PRICE_KEYS if (p := number(x.get(k))) is not None), None)
        km = next((v for k in KM_KEYS if (v := number(x.get(k))) is not None), None)
        right = f"€{price:g}" if price is not None else f"{km:.1f} km" if km is not None else None
        url = next((u for k in URL_KEYS if (u := https(x.get(k)))), None)
        rows.append(row(first_text(x, NAME_KEYS), sub=first_text(x, SUB_KEYS, 80) or None, right=right, url=url, n=i, at=point(x)))
    sources = [s for s in data.get("sources") or [] if isinstance(s, Mapping)] if isinstance(data.get("sources"), list) else []
    if isinstance(data.get("source"), Mapping):
        sources.append(data["source"])
    pretty = title.replace("_", " ").strip().capitalize()
    return board(pretty, rows=rows, sources=sources)
