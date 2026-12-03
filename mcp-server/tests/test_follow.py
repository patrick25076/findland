"""A booking card that cannot follow itself: the assistant is told to keep checking, the card offers Check again,
get_booking is marked callable from the card, and Patrick's new door and booking fields are read."""

import re
from datetime import UTC, datetime
from typing import Any

import pytest

from findland_mcp import cards
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.server import listed_tools
from findland_mcp.tools import FindLand, text_answer
from findland_mcp.views import STEPS, booking_view

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
BOOK: dict[str, Any] = {
    "business_id": "door-northwind-huskies",
    "what": "Husky safari",
    "when": "2026-12-04T10:00",
    "party_size": 2,
    "guest_name": "Aino",
}
CARD = cards.TEMPLATE


def bk(status: str, **more: Any) -> dict[str, Any]:
    return {"bookingId": "bk_42", "doorId": "door-x", "status": status, **more}


@pytest.mark.parametrize("status", ["sent_to_owner", "confirmed"])
def test_every_waiting_answer_tells_the_assistant_to_keep_checking(status: str) -> None:
    step = booking_view(bk(status), None)["next_step"]
    assert step == (
        f'Not final yet. Call get_booking with id bk_42, wait true and seen "{status}": it answers as soon as the status '
        "changes, or after about 20 seconds. Keep calling it that way until it says booked, declined or cancelled."
    )


def test_the_cancel_window_says_when_the_fee_settles() -> None:
    v = booking_view(bk("in_window", cancelUntil="2026-12-04T08:10:00Z"), None)
    assert (
        v["next_step"]
        == 'The owner said yes. The fee settles when the cancel window ends at 10:10. Call get_booking with id bk_42, wait true and seen "in_window" to see it settle.'
    )


async def test_the_text_of_a_new_request_says_to_keep_checking_with_its_id() -> None:
    env = await FindLand(FakeUpstream(), clock=lambda: NOW).call("request_booking", BOOK)
    assert env.data is not None and f"Call get_booking with id {env.data['id']}, wait true" in text_answer(env)


def test_get_booking_is_marked_callable_from_the_card_for_both_hosts() -> None:
    tools = {t.name: t for t in listed_tools()}
    meta = tools["get_booking"].meta
    assert meta is not None and meta["ui"]["visibility"] == ["model", "app"] and meta["openai/widgetAccessible"] is True
    other = tools["request_booking"].meta
    assert other is not None and "visibility" not in other["ui"] and "openai/widgetAccessible" not in other  # writes stay the model's


def test_the_card_tries_to_follow_without_the_hint_and_falls_back_to_check_again() -> None:
    follow = CARD[CARD.index("function startFollow") : CARD.index("function stopFollow")]
    assert "if (!caps.serverTools || !ID.test(id)) return;" not in follow  # the capability is a hint, not a gate
    assert "manual = !caps.serverTools" in follow and "++fails >= 2" in follow and "600000" in follow
    check = CARD[CARD.index("function checkAgain") :]
    assert '"Check booking " + id + " again."' in check and "!d.final" in check and "ID.test(id)" in check


def test_every_row_and_the_business_card_ask_in_the_persons_words() -> None:
    assert re.search(r"function askText\(b, when, party\)", CARD)
    assert '"Ask " + name + (OFFER.test(o) ? " for the " + o : "")' in CARD
    contents = CARD[CARD.index("function contents") : CARD.index("function feature")]
    assert "askButton(r," in contents and "r.bookable && ID.test" not in contents  # every row, not only bookable ones
    assert 'btn.textContent = "Asked"' in CARD and "canMessage()" in CARD


async def test_the_ask_words_have_a_day_label_for_the_time_asked() -> None:
    env = await FindLand(FakeUpstream(), clock=lambda: NOW).call(
        "find_businesses", {"query": "husky safari", "town": "Rovaniemi", "when": "2026-12-06T21:00", "party_size": 2}
    )
    assert env.data is not None and env.data["request"]["when_label"] == "Sun 6 Dec at 21:00"
    biz = await FindLand(FakeUpstream(), clock=lambda: NOW).call("get_business", {"id": "door-northwind-huskies"})
    assert biz.data is not None and re.fullmatch(
        r"[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} at \d{1,2}:\d{2}", biz.data["times"][0]["when_label"]
    )


def test_a_claimed_door_reached_by_a_call_shows_called_in_five_steps() -> None:
    door = {"doorId": "door-x", "name": "Koski Plumbing", "claimed": True, "canBook": True, "reachBy": "call"}
    v = booking_view(bk("sent_to_owner", channel="call", charged=False), door)
    assert [s["label"] for s in v["steps"]] == ["Asked", "Called", "Yes", "Window", "Credit"]
    assert v["say"] == "Called Koski Plumbing with the request." and v["charged"] is False and v["claimed"] is True


def test_a_door_paused_by_its_own_charge_keeps_five_steps_with_credit_lit() -> None:
    paused = {"doorId": "door-x", "name": "Koski Plumbing", "claimed": False, "canBook": False, "reachBy": "link"}
    v = booking_view(bk("charged", charged=True), paused)
    assert [s["label"] for s in v["steps"]] == list(STEPS) and all(s["on"] for s in v["steps"]) and v["final"] is True


class Steps:
    """An upstream whose booking moves through the given statuses, one per get_booking."""

    mode = "live"

    def __init__(self, *statuses: str) -> None:
        self.statuses, self.calls = list(statuses), 0

    async def call(self, name: str, arguments: Any, *, write: bool = False) -> Any:
        from findland_mcp.upstream import Reply

        if name != "get_booking":
            return Reply({}, True, "not here")
        status = self.statuses[min(self.calls, len(self.statuses) - 1)]
        self.calls += 1
        return Reply(bk(status), False, "")


def quick(up: Steps) -> FindLand:
    fl = FindLand(up, clock=lambda: NOW)  # type: ignore[arg-type]
    fl.wait_for, fl.wait_step = 0.5, 0.01
    return fl


async def test_wait_answers_as_soon_as_the_status_changes() -> None:
    up = Steps("sent_to_owner", "sent_to_owner", "in_window")
    env = await quick(up).call("get_booking", {"id": "bk_42", "wait": True, "seen": "sent_to_owner"})
    assert env.data is not None and env.data["status"] == "in_window" and up.calls == 3


async def test_wait_answers_at_once_when_the_status_already_moved_past_what_was_seen() -> None:
    up = Steps("in_window")
    env = await quick(up).call("get_booking", {"id": "bk_42", "wait": True, "seen": "sent_to_owner"})
    assert env.data is not None and env.data["status"] == "in_window" and up.calls == 1


async def test_wait_gives_up_after_its_time_with_the_same_status() -> None:
    up = Steps("sent_to_owner")
    env = await quick(up).call("get_booking", {"id": "bk_42", "wait": True})
    assert env.data is not None and env.data["status"] == "sent_to_owner" and 2 < up.calls < 80


async def test_without_wait_get_booking_looks_once() -> None:
    up = Steps("sent_to_owner", "in_window")
    env = await quick(up).call("get_booking", {"id": "bk_42"})
    assert env.data is not None and env.data["status"] == "sent_to_owner" and up.calls == 1
