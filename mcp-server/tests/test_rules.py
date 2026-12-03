"""The owner's rules, checked before a request reaches the owner."""

from datetime import UTC, datetime
from typing import Any

from findland_mcp.contracts import Code
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.rules import areas_of, check
from findland_mcp.tools import FindLand

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)  # Thu 11:30 in Helsinki
LIMITS = {"maxPartySize": 4, "days": ["mon", "tue", "wed", "thu", "fri"], "fromHour": 8, "toHour": 16}
AREA = {"about": "area", "value": "Kallio, Vallila and Alppila", "source": "https://x.example/alue", "readAt": "2026-12-03T08:00:00Z"}


def biz(**kw: Any) -> dict[str, Any]:
    return {"doorId": "b", "name": "B", "town": "Helsinki", "canBook": True, "limits": LIMITS, "facts": [AREA], **kw}


def test_a_request_inside_every_rule_passes() -> None:
    assert check(biz(), when="2026-12-04T09:00", party_size=2, area="Kallio", now=NOW) is None


def test_each_rule_names_itself_and_offers_times_that_fit() -> None:
    cases = {
        "time": dict(when="Friday morning", party_size=1, area=None),
        "past": dict(when="2026-12-03T10:00", party_size=1, area=None),
        "party": dict(when="2026-12-04T09:00", party_size=9, area=None),
        "days": dict(when="2026-12-05T09:00", party_size=1, area=None),
        "hours": dict(when="2026-12-04T19:00", party_size=1, area=None),
        "area": dict(when="2026-12-04T09:00", party_size=1, area="Espoo"),
    }
    for rule, args in cases.items():
        broken = check(biz(), now=NOW, **args)  # type: ignore[arg-type]
        assert broken is not None and broken.rule == rule, rule
    hours = check(biz(), when="2026-12-04T19:00", party_size=1, area=None, now=NOW)
    assert hours is not None and hours.hint == "Offer a time that fits: Mon 8:00, Mon 10:00, Mon 12:00."


def test_areas_come_from_limits_first_then_the_area_facts() -> None:
    assert areas_of(biz()) == ["Kallio", "Vallila", "Alppila"]
    assert areas_of(biz(limits={**LIMITS, "areas": ["Töölö"]})) == ["Töölö"]
    assert check(biz(), when="2026-12-04T09:00", party_size=1, area="kallio, helsinki", now=NOW) is None


async def test_a_broken_rule_is_refused_before_anything_is_sent() -> None:
    fake = FakeUpstream()
    app = FindLand(fake, clock=lambda: NOW)
    env = await app.call(
        "request_booking",
        {"business_id": "door-revontuli-sauna", "what": "Sauna", "when": "2026-12-04T09:00", "party_size": 2, "guest_name": "Aino"},
    )
    assert env.refusal is not None and env.refusal.code == Code.RULE_BLOCKED
    assert "14:00 and 22:00" in env.refusal.reason and env.refusal.next_step.hint.startswith("Offer a time that fits: Fri 14:00")
    assert [c[0] for c in fake.calls] == ["get_door"]  # nothing was sent to the owner
