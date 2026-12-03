"""Fixes from the whole-system review: the card follows to charged, ties keep the app's order (test_rank), the
offer that matches the request, no "door" for a guest, plain known refusals."""

from datetime import UTC, datetime
from typing import Any

import pytest

from findland_mcp import cards
from findland_mcp.contracts import Code
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import FindLand, text_answer
from findland_mcp.upstream import Outcome, Reply
from findland_mcp.views import NOT_NOW, booking_view, matching_first, said

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)


def test_cards_are_version_3_and_an_old_address_still_answers() -> None:
    assert cards.uri("booking") == "ui://findland/booking-v3.html"
    old, new = cards.read("ui://findland/booking-v1.html"), cards.read("ui://findland/booking-v3.html")
    assert old is not None and new is not None and old[0] == new[0]


@pytest.mark.parametrize(
    ("status", "final"),
    [
        ("confirmed", False),
        ("in_window", False),
        ("charged", True),
        ("declined", True),
        ("cancelled", True),
        ("refused", True),
        ("counter_offer", True),
    ],
)
def test_the_card_follows_a_yes_through_the_window_and_stops_at_a_final_state(status: str, final: bool) -> None:
    assert booking_view({"bookingId": "b", "doorId": "d", "status": status}, None)["final"] is final


def test_the_follow_cap_is_still_ten_minutes() -> None:
    assert "Date.now() - started > 600000" in cards.TEMPLATE


def test_the_offer_that_matches_the_request_comes_first() -> None:
    offers = [{"name": "Husky safari, 2 hours"}, {"name": "Northern Lights snowmobile tour"}, {"name": "Sauna evening"}]
    assert matching_first(offers, "northern light tour")[0]["name"] == "Northern Lights snowmobile tour"
    assert matching_first(offers, "plumber") == offers  # nothing in common: the business's own order


async def test_a_search_row_and_its_text_show_the_matching_offer() -> None:
    env = await FindLand(FakeUpstream(), clock=lambda: NOW).call("find_businesses", {"query": "kennel puppies", "town": "Rovaniemi"})
    assert env.data is not None
    row = next(r for r in env.data["results"] if r["id"] == "door-northwind-huskies")
    assert row["offers"][0]["name"].startswith("Kennel visit")
    assert "Kennel visit with puppies" in text_answer(env)


@pytest.mark.parametrize(
    ("theirs", "guest"),
    [
        ("door is switched off", NOT_NOW),
        ("wallet empty: the door is paused until the owner tops up", NOT_NOW),
        ("door is not claimed by its owner yet", "This business does not take bookings through FindLand."),
        ("door not found", "This business is not on FindLand."),
        ("The door owner is away", "The business owner is away"),
    ],
)
def test_a_guest_never_reads_door_wallet_or_credit(theirs: str, guest: str) -> None:
    out = said(theirs)
    assert out == guest and "door" not in out.lower() and "wallet" not in out.lower()


def test_a_refused_booking_says_the_mapped_reason_plainly() -> None:
    v = booking_view({"bookingId": "b", "doorId": "d", "status": "refused", "refusedReason": "wallet empty"}, None)
    assert v["say"] == f"Refused. {NOT_NOW}"


@pytest.mark.parametrize(
    ("message", "reason"),
    [
        ("booking is charged, cannot cancel", "This booking is already paid and can no longer be cancelled."),
        ("booking is declined, cannot cancel", "The business said no to this booking, so there is nothing to cancel."),
        ("something new went wrong", "FindLand's booking service said no."),
    ],
)
async def test_a_known_refusal_is_said_plainly_and_an_unknown_one_stays_generic(message: str, reason: str) -> None:
    class Says(FakeUpstream):
        async def call(self, tool: str, args: Any, *, write: bool) -> Outcome:
            return Reply({"error": message}, True, "")

    env = await FindLand(Says(), clock=lambda: NOW).call("cancel_booking", {"id": "bk_1"})
    assert env.refusal is not None and env.refusal.code == Code.UPSTREAM_REFUSED and env.refusal.reason == reason
