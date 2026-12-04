"""One builder per shown object (kit rule 12): the business, the ranked list and the booking, as the JSON block,
the card and the text answer all show them. Text from a business's website is data: it is cut to a line here and
only ever set as text by the card.
"""

import colorsys
import re
from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any, Final

from findland_mcp.rank import (
    DAY_NAMES,
    HELSINKI,
    Ask,
    Local,
    Ranked,
    Ranking,
    content_words,
    demo_site,
    facts_of,
    helsinki_time,
    limits_of,
    matched,
    suggest_times,
)
from findland_mcp.towns import town_of

LOGO: Final = re.compile(r"data:image/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+")
ACCENT: Final = re.compile(r"#[0-9a-fA-F]{6}")
MAX_LOGO: Final = 65_536
ID: Final = re.compile(r"^[A-Za-z0-9_.:-]{1,120}$")
_CONTROL: Final = re.compile(r"[\x00-\x1f\x7f]+")
MONTHS: Final = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
DAYS_LONG: Final = {
    "mon": "Monday",
    "tue": "Tuesday",
    "wed": "Wednesday",
    "thu": "Thursday",
    "fri": "Friday",
    "sat": "Saturday",
    "sun": "Sunday",
}
# The facts the prose names, in this order, and how it introduces each (the value is the business's own words).
PROSE: Final = (("offer", ""), ("area", "Covers "), ("hours", "Open "), ("price", ""), ("register", ""), ("weather", ""))
LOWER: Final = frozenset({"Daily", "Every", "Weekdays", "Weekends", "Mostly", "Usually"})
# Where a booking card stops following. Not `confirmed` or `in_window`: a yes is followed through the cancel window
# to `charged` (the fee leaving the wallet; the FindLand app moves `confirmed` to `in_window` at once). For a
# business with no owner on FindLand (`claimed: false`) nothing follows a yes, so there `confirmed` is the end.
FINAL: Final = frozenset({"charged", "declined", "counter_offer", "cancelled", "refused"})


def line(value: object, limit: int = 160) -> str:
    """Outside text as one plain line of at most `limit` characters."""
    flat = " ".join(_CONTROL.sub(" ", str(value or "")).split())
    return flat if len(flat) <= limit else flat[: limit - 1].rstrip() + "…"


NOT_NOW: Final = "This business is not taking requests through FindLand right now."
NOT_ON_FINDLAND: Final = "FindLand can't reach this business yet."
# The FindLand app's own reasons (src/app/api/mcp/tools.ts whyNotBookable, src/flow/booking-flow.ts refusalFor) as a
# guest reads them. Wallets, credits and pauses are the owner's business: a guest only hears NOT_NOW.
GUEST_REASONS: Final = (
    (re.compile(r"wallet|credit|paused|switched (this door )?off|door is (switched )?off|right now", re.IGNORECASE), NOT_NOW),
    (re.compile(r"not claimed|has not claimed", re.IGNORECASE), NOT_ON_FINDLAND),
    (re.compile(r"^door not found", re.IGNORECASE), "This business is not on FindLand."),
)
_DOOR: Final = re.compile(r"\b([Dd])oor(s?)\b")


def said(value: object, limit: int = 200) -> str:
    """A sentence from the FindLand app (a refusal's reason, why a business cannot be asked) in a guest's words:
    its known internal reasons mapped (GUEST_REASONS), and "door", its word for a business, never shown."""
    text = line(value, limit)
    for pattern, guest in GUEST_REASONS:
        if pattern.search(text):
            return guest
    return _DOOR.sub(lambda m: ("B" if m.group(1) == "D" else "b") + ("usinesses" if m.group(2) else "usiness"), text)


def https(url: object) -> str | None:
    u = str(url or "")
    return u if u.startswith("https://") and len(u) <= 2048 and not re.search(r"[\s\"'<>\\`]", u) else None


def book_direct(b: Mapping[str, Any]) -> dict[str, Any] | None:
    """For a business FindLand does not ask for you: the address where a guest books it on its own site (read from its
    booking system, e.g. FareHarbor or Bokun), so the card can offer "Book on their site". None when no link is known."""
    if b.get("canBook") is True:
        return None
    link = b.get("bookingLink")
    url = https(b.get("bookUrl")) or (https(link.get("url")) if isinstance(link, Mapping) else None)
    if not url:
        return None
    engine = line(b.get("bookingEngine"), 40) or None
    return {"url": url, "engine": engine, "form": bool(engine and re.search(r"form|enquiry|contact", engine, re.I))}


def short_source(url: str) -> str:
    short = re.sub(r"^https?://(www\.)?", "", url).split("?")[0].rstrip("/")
    return short if len(short) <= 48 else short.split("/")[0]


def read_at_label(raw: object) -> str | None:
    try:
        at = datetime.fromisoformat(str(raw))
    except ValueError:
        return None
    local = at.astimezone(HELSINKI) if at.tzinfo else at
    return f"read {local.day} {MONTHS[local.month - 1]}, {local.hour:02d}:{local.minute:02d}"


# ---------- the business's own look ----------


def _lum(rgb: tuple[float, float, float]) -> float:
    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast(a: str, b: str) -> float:
    la, lb = _lum(_rgb(a)), _lum(_rgb(b))
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def _rgb(hex6: str) -> tuple[float, float, float]:
    h = hex6.lstrip("#")
    return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255)


def _hex(rgb: tuple[float, float, float]) -> str:
    return "#" + "".join(f"{round(max(0.0, min(1.0, c)) * 255):02x}" for c in rgb)


def readable_accent(hex6: str, on: str = "#ffffff", ratio: float = 4.5) -> str:
    """The colour darkened until `on` text reads on it at `ratio` (WCAG AA), as findland's accent.ts does for a
    logo's colour. Its hue stays."""
    rgb = _rgb(hex6)
    for _ in range(40):
        if contrast(_hex(rgb), on) >= ratio:
            break
        rgb = (rgb[0] * 0.9, rgb[1] * 0.9, rgb[2] * 0.9)
    return _hex(rgb)


def fallback_accent(name: str) -> str:
    """A steady colour from the name (findland's door-look.ts::fallbackAccent: hue from the name, 55% saturation,
    38% lightness), as hex."""
    h = 0
    for c in name:
        h = (h * 31 + ord(c)) % 360
    r, g, b = colorsys.hls_to_rgb(h / 360, 0.38, 0.55)
    return _hex((r, g, b))


def monogram(name: str) -> str:
    words = [w for w in re.split(r"[^\w]+", name) if w and w[0].isalpha()]
    letters = "".join(w[0] for w in words[:2]) or (name[:1] or "?")
    return letters.upper()


def look(b: Mapping[str, Any]) -> dict[str, str]:
    """Logo (only a checked `data:image` address under 64 KB: the card fetches nothing), accent (the business's own
    when it sends one, else steady from its name; darkened until white reads on it), and a monogram."""
    name = line(b.get("name"), 80)
    out = {"monogram": monogram(name)}
    raw_accent = b.get("accent")
    accent = raw_accent if isinstance(raw_accent, str) and ACCENT.fullmatch(raw_accent) else fallback_accent(name)
    out["accent"] = readable_accent(accent.lower())
    for f in facts_of(b):
        if f.get("about") in ("logo", "image"):
            v = str(f.get("value") or "")
            if len(v) <= MAX_LOGO and LOGO.fullmatch(v):
                out["logo"] = v
                break
    return out


# ---------- the business ----------


def sample(b: Mapping[str, Any]) -> bool:
    """Sample data: every address it names is on the reserved `.example` domain."""
    urls = [str(b.get("website") or "")] + [str(f.get("source") or f.get("sourceUrl") or "") for f in facts_of(b)]
    hosts = [re.sub(r"^https?://", "", u).split("/")[0] for u in urls if u]
    return bool(hosts) and all(h.endswith(".example") for h in hosts)


def made_up(b: Mapping[str, Any]) -> bool:
    """A business that is not a real company: sample data, or the team's own demo business on findland.app.
    Never looked up in the business register (a "not found" there would only be noise)."""
    return sample(b) or demo_site(b)


def based_in(town: str, facts: Sequence[Mapping[str, Any]]) -> str:
    """The town a business is listed under, with "(based in Rovaniemi)" when its own pages name another of our towns
    (a Rovaniemi company that runs tours in Saariselkä). A village of the same town is the same town."""
    stated = next((line(f.get("value"), 60) for f in facts if f.get("about") == "town" and f.get("value")), "")
    here, home = town_of(town), town_of(stated)
    return f"{town} (based in {home.name})" if here and home and here.key != home.key else town


def fact_view(f: Mapping[str, Any]) -> dict[str, Any]:
    src = https(f.get("source") or f.get("sourceUrl"))
    out = {
        "about": line(f.get("about"), 40),
        "value": line(f.get("value"), 240),
        "source": src,
        "read_at": str(f.get("readAt") or f.get("read_at") or "") or None,
    }
    if f.get("license"):  # public data (aura.py) names its licence
        out["license"] = line(f.get("license"), 40)
    return out


def prose(facts: Sequence[Mapping[str, Any]], town: str, method: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """The facts as one paragraph with numbered source notes: parts (text, note number or None) and the notes
    (number, source, its short form, when it was read). Facts from the same page share a number."""
    notes: list[dict[str, Any]] = []
    by_source: dict[str, int] = {}

    def note(f: Mapping[str, Any]) -> int | None:
        src = f.get("source")
        if not isinstance(src, str):
            return None
        if src not in by_source:
            by_source[src] = len(notes) + 1
            n = {"n": by_source[src], "source": src, "short": short_source(src), "read": read_at_label(f.get("read_at"))}
            if f.get("license"):
                n["license"] = f["license"]
            notes.append(n)
        return by_source[src]

    parts: list[dict[str, Any]] = []
    if town:
        parts.append({"text": f"In {town}. ", "note": None})
    for about, lead in PROSE:
        chosen = [f for f in facts if f["about"] == about][:3]
        for i, f in enumerate(chosen):
            joiner = "" if i == 0 else ("; " if i < len(chosen) - 1 else " and ")
            value = f["value"].rstrip(".")
            if lead and i == 0 and value.split(" ")[0] in LOWER:
                value = value[:1].lower() + value[1:]  # "Open daily", not "Open Daily"
            text = f"{joiner}{lead if i == 0 else ''}{value}"
            parts.append({"text": text, "note": note(f)})
        if chosen:
            parts.append({"text": ". ", "note": None})
    if method and method != "unknown":
        parts.append({"text": f"Takes bookings by {method}.", "note": None})
    return parts, notes


def day_label(t: Local) -> str:
    """ "Sat 6 Dec at 21:00": the words a card's Ask sends."""
    return f"{DAY_NAMES[t.weekday]} {t.day.day} {MONTHS[t.day.month - 1]} at {t.hour}:{t.minute:02d}"


def times_view(times: Sequence[Local]) -> list[dict[str, str]]:
    return [
        {"at": t.iso(), "day": DAY_NAMES[t.weekday], "clock": f"{t.hour}:{t.minute:02d}", "label": t.label(), "when_label": day_label(t)}
        for t in times
    ]


def business_view(
    b: Mapping[str, Any],
    *,
    now: datetime,
    ranked: Ranked | None = None,
    ask: Ask | None = None,
    extra: Sequence[Mapping[str, Any]] = (),
) -> dict[str, Any]:
    """`extra`: facts from Finland's public data (the register entry, the forecast), shown like the business's own.
    A register lookup that found nothing is only `register: "not_found"`, never a fact."""
    facts = [fact_view(f) for f in facts_of(b) if f.get("about") not in ("logo", "image")]
    facts += [fact_view(f) for f in extra if f.get("value")]
    register = next(
        ("found" if f.get("value") else str(f.get("status") or "") or None for f in extra if f.get("about") == "register"), None
    )
    name = line(b.get("name"), 80)
    town = based_in(line(b.get("town"), 60), facts_of(b))
    method = line(b.get("takesBookingsBy") or b.get("bookingMethod"), 20)
    parts, notes = prose(facts, town, method)
    bookable = b.get("canBook") is True
    lim = limits_of(b)
    view: dict[str, Any] = {
        "id": line(b.get("doorId") or b.get("id"), 120),
        "name": name,
        "town": town,
        "website": https(b.get("website")),
        "offers": [
            {"name": line(o.get("name"), 120), "price": line(o.get("price"), 60) or None}
            for o in (b.get("offers") or [])
            if isinstance(o, Mapping)
        ][:8],
        "hours": line(b.get("hours"), 120) or None,
        "phone": line(b.get("phone"), 40) or None,
        "email": line(b.get("email"), 120) or None,
        "takes_bookings_by": method or None,
        "limits": dict(lim) if lim else None,
        "bookable": bookable,
        "why_not": said(b.get("whyNot")) or None,
        "book_direct": book_direct(b),
        "claimed": b.get("claimed") if isinstance(b.get("claimed"), bool) else None,
        "reach_by": channel_of(b),
        "register": register,
        "facts": facts,
        "prose": parts,
        "notes": notes,
        "look": look(b),
        "sample": sample(b),
        "times": times_view(suggest_times(lim, ask.when if ask else None, now)),
    }
    if ranked is not None:
        view["chips"] = list(ranked.chips)
        view["why"] = {
            "fits_time": ranked.why.fits_time,
            "in_area": ranked.why.in_area,
            "bookable_now": ranked.why.bookable_now,
            "answers_fast": ranked.why.answers_fast,
            "sourced_facts": ranked.why.sources,
            "matches": ranked.why.matches,
            "oldest_fact_hours": None if ranked.why.fresh_hours is None else round(ranked.why.fresh_hours, 1),
        }
        view["why_not"] = said(ranked.why_not) or None
        view["line"] = row_line(ranked)
    return view


def row_line(r: Ranked) -> str:
    """One sentence for a ranked row: its chips, or why it cannot be asked."""
    labels = [c["label"] for c in r.chips if c["key"] != "bookable_now"]
    if r.why.bookable_now:
        labels.insert(0, "Bookable now")
    out = ", ".join([labels[0]] + [lab[:1].lower() + lab[1:] for lab in labels[1:]]) + "." if labels else ""
    if r.why_not:
        out = (out + " " if out else "") + said(r.why_not)
    return out.strip()


def title_of(ask: Ask) -> str:
    """The list's headline: what was asked, where, when. The asker's own words, cut to a line."""
    words = line(ask.query, 60)
    head = words[:1].upper() + words[1:]
    if ask.town:
        head += f" in {line(ask.town, 40)}"
    at = helsinki_time(ask.when) if ask.when else None
    if at:
        head += f", {at.label()}"
    return head


def matching_first(offers: list[dict[str, Any]], query: str) -> list[dict[str, Any]]:
    """The offer that shares the most words with the request first (a row shows its first offer), by the ranking's
    own matcher (`rank.matched`): "lights" matches "light". No word in common: the business's own order."""
    asked = content_words(query)
    if not offers or not asked:
        return offers
    hits = [matched(asked, str(o.get("name") or "")) for o in offers]
    best = max(range(len(offers)), key=lambda i: (hits[i], -i))
    return offers if hits[best] == 0 else [offers[best], *offers[:best], *offers[best + 1 :]]


def comparison_view(ranking: Ranking, ask: Ask, *, now: datetime) -> dict[str, Any]:
    rows = [business_view(r.business, now=now, ranked=r, ask=ask) for r in ranking.ranked]
    for i, row in enumerate(rows, start=1):
        row["rank"] = i
        row["offers"] = matching_first(row["offers"], ask.query)
    return {
        "title": title_of(ask),
        "request": {
            "query": ask.query,
            "town": ask.town,
            "when": ask.when,
            "when_label": day_label(at) if (at := helsinki_time(ask.when) if ask.when else None) else None,
            "party_size": ask.party_size,
        },
        "results": rows,
        "count": len(rows),
        "bookable": sum(1 for r in rows if r["bookable"]),
        "more": ranking.more,
        "left_out": [{"id": x.id, "name": line(x.name, 80), "reason": x.reason} for x in ranking.left_out],
        "order": ranking.order,
    }


# ---------- the booking ----------

STEPS: Final = ("Asked", "Sent", "Yes", "Window", "Credit")
# status -> (dots lit, tone, the sentence the card and the text say)
STATUS: Final[dict[str, tuple[int, str, str]]] = {
    "requested": (1, "wait", "Asking the owner."),
    "sent_to_owner": (2, "wait", "Waiting for the owner."),
    "confirmed": (3, "ok", "The owner said yes."),
    "in_window": (4, "ok", "The owner said yes. The guest can still cancel for a short while."),
    "charged": (5, "ok", "Booked."),
    "declined": (2, "no", "The owner said no."),
    "counter_offer": (2, "wait", "The owner offered another time."),
    "cancelled": (0, "off", "Cancelled."),
    "refused": (1, "no", "Refused."),
}


# status -> what the assistant does next. Ours, never the FindLand app's free text (kit rule 6).
# A card cannot always follow itself (a host may not let it call tools), so every answer that is not final tells the
# assistant, in plain words with the id, to keep checking. `wait` makes each check last until something changes, so a
# conversation shows one card per change instead of many alike.
FOLLOW: Final = (
    'Not final yet. Call get_booking with id {id}, wait true and seen "{status}": it answers as soon as the status '
    "changes, or after about 20 seconds. Keep calling it that way until it says booked, declined or cancelled."
)
NEXT: Final[dict[str, str]] = {
    "requested": FOLLOW,
    "sent_to_owner": FOLLOW,
    "confirmed": FOLLOW,
    "in_window": 'The owner said yes. The fee settles when the cancel window ends{at}. Call get_booking with id {id}, wait true and seen "in_window" to see it settle.',
    "charged": "Tell the user it is booked.",
    "declined": "Tell the user the owner said no, and offer other businesses from find_businesses.",
    "counter_offer": "Ask the user whether the other time suits them, then call answer_offer with their answer.",
    "cancelled": "Tell the user it is cancelled.",
    "refused": "Tell the user why, and offer other businesses from find_businesses.",
}


# How a request reaches a business, when the FindLand app says (`reachBy` or `channel` on a door, `channel` on a
# booking): (the step's label, the sentence once sent, the sentence on the business). Unknown: today's wording.
CHANNELS: Final[dict[str, tuple[str, str, str]]] = {
    "form": ("Form sent", "Sent to {name} through their booking form.", "Requests reach them through their own booking form."),
    "whatsapp": ("WhatsApp sent", "Sent to {name} by WhatsApp.", "Requests reach them by WhatsApp."),
    "call": ("Called", "Called {name} with the request.", "Requests reach them by a phone call."),
    "link": ("Sent", "Waiting for the owner.", "Requests go straight to the owner."),
}
UNCLAIMED_STEPS: Final = ("Asked", "Sent", "Yes")


def channel_of(*sources: Mapping[str, Any] | None) -> str | None:
    """The first known channel named by a booking or its business, read from fields the FindLand app may send."""
    for src in sources:
        for key in ("channel", "reachBy"):
            value = str((src or {}).get(key) or "").strip().lower()
            if value in CHANNELS:
                return value
    return None


def unclaimed(business: Mapping[str, Any] | None, booking: Mapping[str, Any] | None = None) -> bool:
    """A business with no owner on FindLand that can still be asked: `claimed: false` with `canBook: true`. Not a
    paused one: the FindLand app also says `claimed: false` for a door whose wallet ran out (often right after the
    charge this booking made), and that booking keeps its five steps. A door without the field is treated as today."""
    if business is None or business.get("claimed") is not False or business.get("canBook") is not True:
        return False
    return not booking or (booking.get("status") not in ("in_window", "charged") and booking.get("charged") is not True)


def next_step(status: str, bid: str, until: Local | None, open_door: bool) -> str | None:
    text = NEXT.get(status)
    if text is None:
        return None
    if open_door and status == "confirmed":
        text = "Tell the user the business said yes."  # no wallet follows a yes from a business with no owner here
    text = text.format(id=bid, status=status, at=f" at {until.hour:02d}:{until.minute:02d}" if until else "")
    return text.replace("the owner", "the business") if open_door else text


def booking_view(bk: Mapping[str, Any], business: Mapping[str, Any] | None) -> dict[str, Any]:
    status = str(bk.get("status") or "")
    lit, tone, say = STATUS.get(status, (1, "wait", "Status unknown."))
    channel = channel_of(bk, business)
    who = line((business or {}).get("name"), 80) or "the business"
    open_door = unclaimed(business, bk)
    if open_door:  # no owner in FindLand: the business itself answers, and no wallet steps follow a yes
        say = say.replace("the owner", who).replace("The owner", who)
    if status == "sent_to_owner" and channel:
        say = CHANNELS[channel][1].format(name=who)
    req: Mapping[str, Any] = r if isinstance(r := bk.get("request"), Mapping) else {}
    when = str(req.get("when") or "")
    at = helsinki_time(when) if when else None
    answer: Mapping[str, Any] = o if isinstance(o := bk.get("ownerAnswer"), Mapping) else {}
    other = helsinki_time(str(answer.get("otherTime"))) if answer.get("otherTime") else None
    if status == "counter_offer" and other:
        say = f"The owner offered {other.label()} instead."
    reason = said(bk.get("reason") or bk.get("refusedReason")) or None
    if status == "refused" and reason:
        ours = reason in (guest for _, guest in GUEST_REASONS)
        say = f"Refused. {reason}" if ours else f'Refused. The reason given: "{reason}"'  # their words, quoted as data
    until = helsinki_time(str(bk.get("cancelUntil"))) if bk.get("cancelUntil") else None
    if status == "in_window" and until:
        say = f"The owner said yes. The guest can cancel until {until.hour:02d}:{until.minute:02d}."
    biz: dict[str, Any] = {"id": line(bk.get("doorId"), 120)}
    if business:
        biz.update({"name": line(business.get("name"), 80), "town": line(business.get("town"), 60), "look": look(business)})
    return {
        "id": line(bk.get("bookingId") or bk.get("id"), 120),
        "status": status,
        "final": status in FINAL or (open_door and status == "confirmed"),
        "say": say,
        "tone": tone,
        "steps": [
            {"label": CHANNELS[channel][0] if (s == "Sent" and channel) else s, "on": i < lit}
            for i, s in enumerate(UNCLAIMED_STEPS if open_door else STEPS)
        ],
        "channel": channel,
        "claimed": business.get("claimed") if business and isinstance(business.get("claimed"), bool) else None,
        "charged": bk.get("charged") if isinstance(bk.get("charged"), bool) else None,
        "business": biz,
        "request": {
            "what": line(req.get("what"), 120),
            "when": when or None,
            "clock": f"{at.hour}:{at.minute:02d}" if at else None,
            "day": f"{DAYS_LONG[at.weekday]} {at.day.day} {MONTHS[at.day.month - 1]}" if at else None,
            "party_size": req.get("partySize") if isinstance(req.get("partySize"), int) else None,
        },
        "owner_answer": {
            "kind": line(answer.get("kind"), 20) or None,
            "other_time": other.iso() if other else None,
            "other_label": other.label() if other else None,
        }
        if answer
        else None,
        "reason": reason,
        "cancel_until": str(bk.get("cancelUntil")) if bk.get("cancelUntil") else None,
        "next_step": next_step(status, line(bk.get("bookingId") or bk.get("id"), 120), until, open_door),
        "sample": bool(business and sample(business)),
    }
