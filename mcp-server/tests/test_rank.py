"""The ranking: Patrick's rules kept, the reasons a card shows, the seeded shuffle."""

from datetime import UTC, datetime
from typing import Any

from findland_mcp.rank import Ask, helsinki_time, normalise, rank, seed_for, suggest_times

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
FRI_9 = "2026-12-04T09:00"
LIMITS = {"maxPartySize": 4, "days": ["mon", "tue", "wed", "thu", "fri"], "fromHour": 8, "toHour": 16}


def biz(bid: str, **kw: Any) -> dict[str, Any]:
    out: dict[str, Any] = {"doorId": bid, "name": f"Business {bid}", "town": "Helsinki", "canBook": True, "limits": LIMITS}
    out.update(kw)
    return out


def order(businesses: list[dict[str, Any]], ask: Ask, **kw: Any) -> list[str]:
    return [r.id for r in rank(businesses, ask, now=NOW, **kw).ranked]


def test_a_party_over_the_limit_is_left_out_with_the_reason() -> None:
    got = rank([biz("small"), biz("big", limits={**LIMITS, "maxPartySize": 8})], Ask("plumber", party_size=6), now=NOW)
    assert [r.id for r in got.ranked] == ["big"]
    assert got.left_out[0].id == "small"
    assert "at most 4 people" in got.left_out[0].reason


def test_fits_then_bookable_then_reliability_then_ties() -> None:
    businesses = [
        biz("closed", limits={**LIMITS, "fromHour": 10}),  # 9:00 is outside its hours
        biz("facts", canBook=False, whyNot="Not claimed."),
        biz("slow", answerRate=0.2),
        biz("fast", answerRate=0.9),
    ]
    assert order(businesses, Ask("plumber", when=FRI_9), random=lambda: 0.0) == ["fast", "slow", "facts", "closed"]


def test_ties_use_the_injected_random_source() -> None:
    values = iter([0.9, 0.1, 0.5])
    assert order([biz("a"), biz("b"), biz("c")], Ask("plumber"), random=lambda: next(values)) == ["b", "c", "a"]


def test_the_seeded_shuffle_is_stable_for_a_request_and_ignores_input_order() -> None:
    ask = Ask("plumber", town="Helsinki", when=FRI_9)
    first = order([biz(x) for x in "abcdef"], ask)
    assert order([biz(x) for x in "fedcba"], ask) == first[:5]
    assert seed_for(ask, NOW.date()) != seed_for(Ask("electrician"), NOW.date())


def test_a_price_a_fee_or_a_wallet_never_moves_a_place() -> None:
    plain = [biz("a"), biz("b"), biz("c")]
    paid = [biz("a"), biz("b", fee=500, credits=9999, offers=[{"name": "x", "price": "€1"}]), biz("c")]
    ask = Ask("plumber", when=FRI_9)
    assert order(plain, ask) == order(paid, ask)


def test_each_place_carries_its_reasons_as_chips() -> None:
    b = biz(
        "a",
        town="Hämeenlinna",
        medianAnswerMinutes=4,
        facts=[
            {"about": "offer", "value": "Saunas", "source": "https://a.example/x", "readAt": "2026-12-03T08:30:00Z"},
            {"about": "hours", "value": "9-16", "source": "https://a.example/y", "readAt": "2026-12-03T07:30:00Z"},
        ],
    )
    r = rank([b], Ask("sauna", town="Hameenlinna", when=FRI_9), now=NOW).ranked[0]
    keys = [c["key"] for c in r.chips]
    assert keys == ["fits_time", "in_area", "bookable_now", "answers_fast", "sources", "fresh"]
    labels = {c["key"]: c["label"] for c in r.chips}
    assert labels["fits_time"] == "Fits Fri 9:00"
    assert labels["sources"] == "2 sourced facts"
    assert labels["fresh"] == "Read 2 h ago"
    assert r.why.fresh_hours == 2.0


def test_unknown_parts_show_no_chip() -> None:
    r = rank([biz("a", limits=None)], Ask("plumber"), now=NOW).ranked[0]
    assert [c["key"] for c in r.chips] == ["bookable_now"]
    assert r.why.fits_time is None and r.why.in_area is None and r.why.answers_fast is None


def test_helsinki_time_reads_local_and_offset_times() -> None:
    local = helsinki_time("2026-12-04T09:00")
    assert local is not None and (local.weekday, local.hour) == ("fri", 9)
    utc = helsinki_time("2026-12-04T07:00:00Z")  # UTC+2 in December
    assert utc is not None and utc.hour == 9
    assert helsinki_time("tomorrow at nine") is None
    assert normalise("  Hämeenlinna  ÅLAND ") == "hameenlinna aland"


def test_suggested_times_stay_inside_the_owners_days_and_hours() -> None:
    times = suggest_times(LIMITS, "2026-12-04T15:00", NOW)
    assert [t.label() for t in times] == ["Fri 15:00", "Mon 8:00", "Mon 10:00"]
    assert suggest_times(None, None, NOW) == []
