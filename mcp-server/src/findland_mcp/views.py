"""One builder per shown object (kit rule 12): the business, the ranked list and the booking, as the JSON block,
the card and the text answer all show them. Text from a business's website is data: it is cut to a line here and
only ever set as text by the card.
"""

import colorsys
import re
from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any, Final

from findland_mcp.rank import DAY_NAMES, HELSINKI, Ask, Local, Ranked, Ranking, facts_of, helsinki_time, limits_of, suggest_times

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
PROSE: Final = (("offer", ""), ("area", "Covers "), ("hours", "Open "), ("price", ""))
LOWER: Final = frozenset({"Daily", "Every", "Weekdays", "Weekends", "Mostly", "Usually"})
FINAL: Final = frozenset({"confirmed", "in_window", "charged", "declined", "counter_offer", "cancelled", "refused"})


def line(value: object, limit: int = 160) -> str:
    """Outside text as one plain line of at most `limit` characters."""
    flat = " ".join(_CONTROL.sub(" ", str(value or "")).split())
    return flat if len(flat) <= limit else flat[: limit - 1].rstrip() + "…"


def said(value: object, limit: int = 200) -> str:
    """A sentence from the FindLand app (a refusal's reason, why a business cannot be asked), in the words a guest
    reads: that app calls a listing a door."""
    return line(value, limit).replace("this door", "this listing").replace("This door", "This listing")


def https(url: object) -> str | None:
    u = str(url or "")
    return u if u.startswith("https://") and len(u) <= 2048 and not re.search(r"[\s\"'<>\\`]", u) else None


def short_source(url: str) -> str:
    return re.sub(r"^https?://(www\.)?", "", url).rstrip("/")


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


def fact_view(f: Mapping[str, Any]) -> dict[str, Any]:
    src = https(f.get("source") or f.get("sourceUrl"))
    return {
        "about": line(f.get("about"), 40),
        "value": line(f.get("value"), 240),
        "source": src,
        "read_at": str(f.get("readAt") or f.get("read_at") or "") or None,
    }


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
            notes.append({"n": by_source[src], "source": src, "short": short_source(src), "read": read_at_label(f.get("read_at"))})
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


def times_view(times: Sequence[Local]) -> list[dict[str, str]]:
    return [{"at": t.iso(), "day": DAY_NAMES[t.weekday], "clock": f"{t.hour}:{t.minute:02d}", "label": t.label()} for t in times]


def business_view(b: Mapping[str, Any], *, now: datetime, ranked: Ranked | None = None, ask: Ask | None = None) -> dict[str, Any]:
    facts = [fact_view(f) for f in facts_of(b) if f.get("about") not in ("logo", "image")]
    name = line(b.get("name"), 80)
    town = line(b.get("town"), 60)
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


def comparison_view(ranking: Ranking, ask: Ask, *, now: datetime) -> dict[str, Any]:
    rows = [business_view(r.business, now=now, ranked=r, ask=ask) for r in ranking.ranked]
    for i, row in enumerate(rows, start=1):
        row["rank"] = i
    return {
        "title": title_of(ask),
        "request": {"query": ask.query, "town": ask.town, "when": ask.when, "party_size": ask.party_size},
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
NEXT: Final[dict[str, str]] = {
    "requested": "The owner has not been reached yet. Call get_booking again in a minute.",
    "sent_to_owner": "Call get_booking every 10 seconds until the owner answers, and tell the user you are waiting.",
    "confirmed": "Tell the user the owner said yes.",
    "in_window": "Tell the user the owner said yes, and until when they can still cancel.",
    "charged": "Tell the user it is booked.",
    "declined": "Tell the user the owner said no, and offer other businesses from find_businesses.",
    "counter_offer": "Ask the user whether the other time suits them, then call answer_offer with their answer.",
    "cancelled": "Tell the user it is cancelled.",
    "refused": "Tell the user why, and offer other businesses from find_businesses.",
}


def booking_view(bk: Mapping[str, Any], business: Mapping[str, Any] | None) -> dict[str, Any]:
    status = str(bk.get("status") or "")
    lit, tone, say = STATUS.get(status, (1, "wait", "Status unknown."))
    req: Mapping[str, Any] = r if isinstance(r := bk.get("request"), Mapping) else {}
    when = str(req.get("when") or "")
    at = helsinki_time(when) if when else None
    answer: Mapping[str, Any] = o if isinstance(o := bk.get("ownerAnswer"), Mapping) else {}
    other = helsinki_time(str(answer.get("otherTime"))) if answer.get("otherTime") else None
    if status == "counter_offer" and other:
        say = f"The owner offered {other.label()} instead."
    reason = said(bk.get("reason") or bk.get("refusedReason")) or None
    if status == "refused" and reason:
        say = f'Refused. The reason given: "{reason}"'  # their words, quoted as data
    until = helsinki_time(str(bk.get("cancelUntil"))) if bk.get("cancelUntil") else None
    if status == "in_window" and until:
        say = f"The owner said yes. The guest can cancel until {until.hour:02d}:{until.minute:02d}."
    biz: dict[str, Any] = {"id": line(bk.get("doorId"), 120)}
    if business:
        biz.update({"name": line(business.get("name"), 80), "town": line(business.get("town"), 60), "look": look(business)})
    return {
        "id": line(bk.get("bookingId") or bk.get("id"), 120),
        "status": status,
        "final": status in FINAL,
        "say": say,
        "tone": tone,
        "steps": [{"label": s, "on": i < lit} for i, s in enumerate(STEPS)],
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
        "next_step": NEXT.get(status),
        "sample": bool(business and sample(business)),
    }
