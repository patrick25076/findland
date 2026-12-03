"""The business's rules, checked here before a request is sent to the FindLand app: the time can be read and has not
passed, the party fits, the day and the hour are ones the owner takes (Helsinki time), and a home visit is in the
area the owner covers. A broken rule is a returned value with the reason and the next step: times that fit.
Pure: the clock is an argument.
"""

import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

from findland_mcp.rank import HELSINKI, facts_of, helsinki_time, limits_of, normalise, outside_hours, over_party, suggest_times

Rule = Literal["time", "past", "party", "days", "hours", "area"]


@dataclass(frozen=True)
class RuleBreak:
    rule: Rule
    reason: str
    hint: str


def areas_of(business: Mapping[str, Any]) -> list[str]:
    """The areas the owner covers: `limits.areas` when the FindLand app sends it, else the business's own `area`
    facts split into names ("Kallio, Vallila and Alppila" is three)."""
    lim = business.get("limits")
    if isinstance(lim, Mapping) and isinstance(lim.get("areas"), list):
        return [str(a) for a in lim["areas"] if str(a).strip()]
    names: list[str] = []
    for f in facts_of(business):
        if f.get("about") == "area":
            names += [p.strip() for p in re.split(r",|\band\b|\bja\b|;|/", str(f.get("value") or "")) if p.strip()]
    return names


def in_area(area: str, covered: list[str]) -> bool:
    asked = normalise(area)
    return any(normalise(c) in asked or asked in normalise(c) for c in covered)


def check(business: Mapping[str, Any], *, when: str, party_size: int, area: str | None, now: datetime) -> RuleBreak | None:
    lim = limits_of(business)
    at = helsinki_time(when)
    if at is None:
        return RuleBreak("time", "The time could not be read.", "Send an ISO date-time in Finnish local time, e.g. 2026-12-04T09:00.")
    local_now = now.astimezone(HELSINKI)
    if (at.day, at.hour, at.minute) < (local_now.date(), local_now.hour, local_now.minute):
        return RuleBreak("past", "That time has already passed in Finland.", _times(lim, None, now))
    too_many = over_party(lim, party_size)
    if too_many:
        return RuleBreak("party", too_many, "Split the group, or find another business with find_businesses.")
    hours = outside_hours(lim, at)
    if hours:
        return RuleBreak("days" if "only on" in hours else "hours", hours, _times(lim, when, now))
    covered = areas_of(business)
    if area and covered and not in_area(area, covered):
        return RuleBreak(
            "area", f"This business covers only {', '.join(covered[:6])}.", "Find a business that covers that area with find_businesses."
        )
    return None


def _times(limits: Mapping[str, Any] | None, when: str | None, now: datetime) -> str:
    fits = suggest_times(limits, None, now) if when is None else suggest_times(limits, when, now)
    return f"Offer a time that fits: {', '.join(t.label() for t in fits)}." if fits else "Ask the user for another time."
