"""What a guest reads about a business that cannot be booked, and the sample-data line for text-only hosts."""

from datetime import UTC, datetime

from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import FindLand, business_sentence, text_answer
from findland_mcp.views import NOT_NOW

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
BASE = {"name": "Apukka Resort", "town": "Rovaniemi", "bookable": False, "times": [{"label": "Fri 10:00"}]}


def test_a_day_or_hour_limit_is_said_with_the_next_possible_time() -> None:
    v = {**BASE, "why_not": "The owner takes bookings only between 9:00 and 17:00."}
    assert (
        business_sentence(v)
        == "Apukka Resort in Rovaniemi. This business takes bookings only between 9:00 and 17:00. The next possible time is Fri 10:00."
    )
    party = {**BASE, "why_not": "The owner takes at most 6 people per booking."}
    assert business_sentence(party) == "Apukka Resort in Rovaniemi. This business takes at most 6 people per booking."


def test_paused_off_or_out_of_credit_never_mentions_wallets() -> None:
    for why in (
        "This business cannot take requests through us right now. Contact them directly.",
        "The owner has switched this door off.",
    ):
        out = business_sentence({**BASE, "why_not": why})
        assert out.endswith(NOT_NOW) and "credit" not in out and "wallet" not in out


def test_not_on_findland_at_all_says_book_directly() -> None:
    unclaimed = {**BASE, "why_not": "The owner has not claimed this listing yet. Facts only: contact them directly."}
    assert business_sentence(unclaimed) == "Apukka Resort in Rovaniemi. Book with them directly by phone or email."


async def test_only_sample_answers_say_they_are_samples_in_the_text() -> None:
    fixture = await FindLand(FakeUpstream(), clock=lambda: NOW).call("find_businesses", {"query": "husky safari", "town": "Rovaniemi"})
    assert text_answer(fixture).endswith("These are sample businesses, not real ones.")
    real = {**FakeUpstream().businesses["door-northwind-huskies"], "website": "https://northwind.fi"}
    real["facts"] = [{**f, "source": "https://northwind.fi/"} for f in real["facts"]]
    live = await FindLand(FakeUpstream([real], mode="live"), clock=lambda: NOW).call("get_business", {"id": "door-northwind-huskies"})
    assert live.mode == "live" and "sample" not in text_answer(live)
