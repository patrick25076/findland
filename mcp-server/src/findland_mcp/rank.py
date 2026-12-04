"""FindLand's ranking, with the reasons a card can show. Pure functions: no I/O, the clock is an argument.

The order is the FindLand app's, always (the lead's decision, 4 December; tasks/NOTE-for-mcp-server-rank1.md): it
ranks by the words asked, then its evidence score, then turns equal results per caller. Nothing here sorts again.
1. A business over its party limit is left out, with the reason.
2. A team demo business (id `door-demo...`) is shown only when the app marked it `demoBusiness: true` itself, which it
   does only while stage calls are on or when it was asked for by id. A second lock: a demo never appears by mistake.
3. Nothing here reads a price, a fee or a wallet balance: no position can be bought.

Added here: the parts of each place as short chips (fits the time, in the area asked, bookable now, answers fast,
facts with sources, facts read recently), so a card can say why without changing the order.
"""

import re
import unicodedata
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Any, Final
from zoneinfo import ZoneInfo

HELSINKI: Final = ZoneInfo("Europe/Helsinki")
DAYS: Final = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")  # date.weekday() order
DAY_NAMES: Final = {"mon": "Mon", "tue": "Tue", "wed": "Wed", "thu": "Thu", "fri": "Fri", "sat": "Sat", "sun": "Sun"}
MAX_RESULTS: Final = 5
NEUTRAL_RELIABILITY: Final = 0.5
FAST_MINUTES: Final = 10
FAST_SHARE: Final = 0.8
FRESH_DAYS: Final = 7
_LOCAL: Final = re.compile(r"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})")
_OFFSET: Final = re.compile(r"(Z|[+-]\d{2}:?\d{2})$")


@dataclass(frozen=True)
class Ask:
    query: str
    town: str | None = None
    when: str | None = None
    party_size: int | None = None


@dataclass(frozen=True)
class Local:
    """A moment as a clock in Helsinki shows it."""

    day: date
    hour: int
    minute: int

    @property
    def weekday(self) -> str:
        return DAYS[self.day.weekday()]

    def label(self) -> str:
        return f"{DAY_NAMES[self.weekday]} {self.hour}:{self.minute:02d}"

    def iso(self) -> str:
        return f"{self.day.isoformat()}T{self.hour:02d}:{self.minute:02d}"


@dataclass(frozen=True)
class Why:
    """The parts of one place, each true, false, or unknown (None), for the card's chips and for tests."""

    matches: str  # "all" the words asked in one offer (or the name), "some", or "none"
    fits_time: bool | None
    in_area: bool | None
    bookable_now: bool
    answers_fast: bool | None
    reliability: float
    sources: int
    fresh_hours: float | None


@dataclass(frozen=True)
class Ranked:
    business: Mapping[str, Any]
    why: Why
    chips: tuple[dict[str, str], ...]
    why_not: str | None

    @property
    def id(self) -> str:
        return str(self.business.get("doorId") or self.business.get("id") or "")


@dataclass(frozen=True)
class LeftOut:
    id: str
    name: str
    reason: str


@dataclass(frozen=True)
class Ranking:
    ranked: tuple[Ranked, ...]
    left_out: tuple[LeftOut, ...] = ()
    more: int = 0  # how many fitted past the cap
    order: str = field(default="the FindLand app's order: the words asked, then its evidence score; equal results take turns")


# ---------- reading the request ----------


def normalise(text: str) -> str:
    """One normaliser for matching: no accents (ä, ö, å match a, o, a), case folded, single spaces."""
    flat = unicodedata.normalize("NFKD", text)
    flat = "".join(c for c in flat if not unicodedata.combining(c))
    return " ".join(flat.casefold().split())


def helsinki_time(when: str) -> Local | None:
    """A date-time as Helsinki's clock shows it. A time without an offset is already Helsinki time (as the
    FindLand app reads it); one with an offset or `Z` is converted. None when it cannot be read."""
    m = _LOCAL.match(when.strip())
    if m and not _OFFSET.search(when.strip()):
        y, mo, d, h, mi = (int(x) for x in m.groups())
        try:
            return Local(date(y, mo, d), h, mi)
        except ValueError:
            return None
    try:
        moment = datetime.fromisoformat(when.strip())
    except ValueError:
        return None
    if moment.tzinfo is None:
        return None
    local = moment.astimezone(HELSINKI)
    return Local(local.date(), local.hour, local.minute)


def limits_of(b: Mapping[str, Any]) -> Mapping[str, Any] | None:
    lim = b.get("limits")
    if not isinstance(lim, Mapping):
        return None
    if not isinstance(lim.get("days"), list) or not all(isinstance(lim.get(k), int) for k in ("fromHour", "toHour")):
        return None
    return lim


def outside_hours(limits: Mapping[str, Any] | None, at: Local | None) -> str | None:
    """Why the time asked is outside the owner's days or hours (Patrick's sentences), or None when it fits or
    there is nothing to check."""
    if limits is None or at is None:
        return None
    days = [str(d) for d in limits["days"]]
    if at.weekday not in days:
        return f"This business takes bookings only on {', '.join(days)}."
    if at.hour < limits["fromHour"] or at.hour >= limits["toHour"]:
        return f"This business takes bookings only between {limits['fromHour']}:00 and {limits['toHour']}:00."
    return None


def over_party(limits: Mapping[str, Any] | None, party: int | None) -> str | None:
    if limits is None or not party or not isinstance(limits.get("maxPartySize"), int):
        return None
    most = int(limits["maxPartySize"])
    return f"This business takes at most {most} people per booking." if party > most else None


# ---------- the parts of one place ----------


def _unit(v: object) -> float | None:
    return float(v) if isinstance(v, int | float) and not isinstance(v, bool) and 0 <= v <= 1 else None


def reliability_of(b: Mapping[str, Any]) -> float:
    """The share of requests the owner answered, when the FindLand app sends it; else 0.5, so new businesses
    are not buried (Patrick's rule)."""
    for key in ("answerRate", "reliability"):
        v = _unit(b.get(key))
        if v is not None:
            return v
    return NEUTRAL_RELIABILITY


def answers_fast(b: Mapping[str, Any]) -> bool | None:
    minutes = b.get("medianAnswerMinutes")
    if isinstance(minutes, int | float) and not isinstance(minutes, bool) and minutes >= 0:
        return minutes <= FAST_MINUTES
    for key in ("answerRate", "reliability"):
        v = _unit(b.get(key))
        if v is not None:
            return v >= FAST_SHARE
    return None


def facts_of(b: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    facts = b.get("facts")
    return [f for f in facts if isinstance(f, Mapping)] if isinstance(facts, list) else []


def sourced(b: Mapping[str, Any]) -> int:
    return sum(1 for f in facts_of(b) if str(f.get("source") or f.get("sourceUrl") or "").startswith("https://"))


def oldest_read_hours(b: Mapping[str, Any], now: datetime) -> float | None:
    ages: list[float] = []
    for f in facts_of(b):
        raw = f.get("readAt") or f.get("read_at")
        if not isinstance(raw, str):
            continue
        try:
            at = datetime.fromisoformat(raw)
        except ValueError:
            continue
        if at.tzinfo is None:
            at = at.replace(tzinfo=UTC)
        ages.append(max(0.0, (now - at).total_seconds() / 3600))
    return max(ages) if ages else None


def read_label(hours: float) -> str:
    if hours < 1:
        return "Read just now"
    if hours < 24:
        return f"Read {int(hours)} h ago"
    return f"Read {int(hours // 24)} d ago"


def chips_of(why: Why, b: Mapping[str, Any], at: Local | None) -> tuple[dict[str, str], ...]:
    """The short chips a card shows: only the parts that hold, in a fixed order."""
    out: list[dict[str, str]] = []
    if why.fits_time and at is not None:
        out.append({"key": "fits_time", "label": f"Fits {at.label()}"})
    if why.in_area:
        out.append({"key": "in_area", "label": f"In {str(b.get('town') or '').strip()[:40]}"})
    if why.bookable_now:
        out.append({"key": "bookable_now", "label": "Bookable now"})
    if why.answers_fast:
        out.append({"key": "answers_fast", "label": "Answers fast"})
    if why.sources:
        out.append({"key": "sources", "label": f"{why.sources} sourced fact{'s' if why.sources != 1 else ''}"})
    if why.fresh_hours is not None and why.fresh_hours <= FRESH_DAYS * 24:
        out.append({"key": "fresh", "label": read_label(why.fresh_hours)})
    return tuple(out)


# ---------- the order ----------


# ---------- relevance: the words asked against what a business offers ----------

# Words that say nothing about what is wanted: English and Finnish glue, people and counts, days and times.
STOPWORDS: Final = frozenset(
    """a an the and or for with without in at on to of near by from me my our us we i you need want looking find book
    booking please some any tonight today tomorrow week weekend morning afternoon people person persons guests guest adults
    adult kids children child family group one two three four five six seven eight nine ten eleven twelve
    mon tue wed thu fri sat sun monday tuesday wednesday thursday friday saturday sunday
    ja tai seka varten kanssa lahella minulle meille huomenna tanaan henkea hengelle henkiloa henkilolle
    see watch experience activity something thing trip tour adventure try like would love best good nice great""".split()
)
# One name for one thing: the northern lights in English, Latin and Finnish all read as "aurora".
SAME: Final = ((re.compile(r"\b(northern\s+lights?|aurora\s+borealis|borealis|revontul\w*)\b"), "aurora"),)


def stem(word: str) -> str:
    """A simple plural fold: huskies is husky, lights is light, tours is tour."""
    if word.endswith("ies") and len(word) > 4:
        return word[:-3] + "y"
    if word.endswith("s") and not word.endswith("ss") and len(word) > 3:
        return word[:-1]
    return word


def content_words(text: str, *, drop: Sequence[str] = ()) -> set[str]:
    """The words of a request that say what is wanted: normalised, stemmed, without glue words, numbers or the town."""
    skip = set(STOPWORDS) | {stem(d) for d in drop} | set(drop)
    plain = normalise(text)
    for pattern, name in SAME:
        plain = pattern.sub(name, plain)
    words = {stem(w) for w in re.split(r"[^\w]+", plain) if len(w) >= 3 and not w.isdigit()}
    return {w for w in words if w not in skip}


def word_match(asked: str, have: str) -> bool:
    """One word asked against one word a business uses: the same stem, or the same first five letters
    ("evening" is not "event")."""
    return asked == have or (len(asked) >= 4 and len(have) >= 4 and (have.startswith(asked[:5]) or asked.startswith(have[:5])))


def matched(asked: set[str], text: str) -> int:
    have = content_words(text)
    return sum(1 for a in asked if any(word_match(a, h) for h in have))


def relevance(b: Mapping[str, Any], asked: set[str]) -> str:
    """ "all" when one offer (or the name and kind) holds every word asked, "some" when any does, else "none".
    Nothing asked (only a town or a time): "all"."""
    if not asked:
        return "all"
    offers = [str(o.get("name") or "") for o in (b.get("offers") or []) if isinstance(o, Mapping)]
    named = " ".join(str(b.get(k) or "") for k in ("name", "kind", "category"))
    best = max([matched(asked, t) for t in [*offers, named]] or [0])
    return "all" if best == len(asked) else "some" if best else "none"


def demo_site(b: Mapping[str, Any]) -> bool:
    """The team's own demo business, on findland.app."""
    host = re.sub(r"^https?://", "", str(b.get("website") or "")).split("/")[0].lower()
    return host == "findland.app" or host.endswith(".findland.app")


def rank(
    businesses: Sequence[Mapping[str, Any]],
    ask: Ask,
    *,
    now: datetime,
    max_results: int = MAX_RESULTS,
) -> Ranking:
    """The businesses the FindLand app found for `ask`, in its order, each with the reasons a card shows."""
    at = helsinki_time(ask.when) if ask.when else None
    town = normalise(ask.town) if ask.town else None
    asked = content_words(ask.query, drop=normalise(ask.town or "").split())
    kept: list[Ranked] = []
    left: list[LeftOut] = []
    for b in businesses:
        bid = str(b.get("doorId") or b.get("id") or "")
        if bid.startswith("door-demo") and b.get("demoBusiness") is not True:
            continue
        lim = limits_of(b)
        too_many = over_party(lim, ask.party_size)
        if too_many:
            left.append(LeftOut(bid, str(b.get("name") or ""), too_many))
            continue
        hours_why = outside_hours(lim, at)
        fits = None if at is None or lim is None else hours_why is None
        bookable = b.get("canBook") is True
        why = Why(
            matches=relevance(b, asked),
            fits_time=fits,
            in_area=None if town is None else normalise(str(b.get("town") or "")) == town,
            bookable_now=bookable,
            answers_fast=answers_fast(b),
            reliability=reliability_of(b),
            sources=sourced(b),
            fresh_hours=oldest_read_hours(b, now),
        )
        upstream_why = b.get("whyNot") if isinstance(b.get("whyNot"), str) else None
        why_not = None if bookable else (upstream_why or hours_why)
        kept.append(Ranked(business=b, why=why, chips=chips_of(why, b, at), why_not=why_not))
    ranked = tuple(kept)
    return Ranking(ranked=ranked[:max_results], left_out=tuple(left), more=max(0, len(ranked) - max_results))


# ---------- times a card offers ----------


def suggest_times(limits: Mapping[str, Any] | None, when: str | None, now: datetime, *, count: int = 3) -> list[Local]:
    """Up to `count` times inside the owner's days and hours: the time asked first when it fits, then the next
    whole hours after it (or after now), skipping days the owner does not take. None without limits: the card
    never invents opening hours."""
    if limits is None:
        at = helsinki_time(when) if when else None
        return [at] if at else []
    asked = helsinki_time(when) if when else None
    start = asked or _next_hour(now)
    out: list[Local] = []
    cursor = datetime(start.day.year, start.day.month, start.day.day, start.hour, start.minute)
    for _ in range(24 * 14):
        local = Local(cursor.date(), cursor.hour, cursor.minute)
        if outside_hours(limits, local) is None:
            out.append(local)
            if len(out) >= count:
                break
            cursor += timedelta(hours=2)  # spread the offered times
            continue
        cursor = (cursor + timedelta(hours=1)).replace(minute=0)
    return out


def _next_hour(now: datetime) -> Local:
    local = now.astimezone(HELSINKI) + timedelta(hours=1)
    return Local(local.date(), local.hour, 0)
