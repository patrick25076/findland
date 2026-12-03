"""Repeat-safe keys protect a retry and never block a fresh request. The FindLand app (src/flow/booking-flow.ts
request) answers any key it has seen with that booking, whatever its state; the fake does the same."""

from datetime import UTC, datetime, timedelta
from typing import Any

from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import FindLand
from findland_mcp.upstream import Failed, Outcome

BOOK: dict[str, Any] = {
    "business_id": "door-northwind-huskies",
    "what": "Husky safari",
    "when": "2026-12-04T10:00",
    "party_size": 2,
    "guest_name": "Aino",
}


class Clock:
    def __init__(self) -> None:
        self.now = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.now


def keys(fake: FakeUpstream) -> list[str]:
    return [c[1]["idempotencyKey"] for c in fake.calls if c[0] == "request_booking"]


async def test_a_retry_while_the_booking_is_open_gets_the_same_booking() -> None:
    fake, clock = FakeUpstream(), Clock()
    f = FindLand(fake, clock=clock)
    first = await f.call("request_booking", BOOK)
    clock.now += timedelta(minutes=5)
    again = await f.call("request_booking", BOOK)
    assert first.data is not None and again.data is not None and first.data["id"] == again.data["id"]
    assert len(set(keys(fake))) == 1


async def test_a_lost_answer_is_retried_with_the_same_key() -> None:
    class Loses(FakeUpstream):
        lost = False

        async def call(self, tool: str, args: Any, *, write: bool) -> Outcome:
            got = await super().call(tool, args, write=write)
            if tool == "request_booking" and not self.lost:
                self.lost = True
                return Failed("unknown", "ReadTimeout")  # the owner got it; the answer did not come back
            return got

    fake = Loses()
    f = FindLand(fake, clock=Clock())
    lost = await f.call("request_booking", BOOK)
    assert lost.refusal is not None and lost.refusal.code == "OUTCOME_UNKNOWN"
    again = await f.call("request_booking", BOOK)
    assert again.data is not None and len(set(keys(fake))) == 1 and len(fake.bookings) == 1


async def test_the_same_request_after_a_cancel_is_a_new_booking() -> None:
    fake = FakeUpstream()
    f = FindLand(fake, clock=Clock())
    first = await f.call("request_booking", BOOK)
    assert first.data is not None
    await f.call("cancel_booking", {"id": first.data["id"]})  # or the demo reset, outside this server
    again = await f.call("request_booking", BOOK)
    assert again.data is not None and again.data["id"] != first.data["id"] and again.data["status"] == "sent_to_owner"
    assert "cancel" not in again.say.lower()  # nothing about it is said to the guest


async def test_the_same_request_after_fifteen_minutes_is_a_new_booking() -> None:
    fake, clock = FakeUpstream(), Clock()
    f = FindLand(fake, clock=clock)
    first = await f.call("request_booking", BOOK)
    clock.now += timedelta(minutes=16)
    later = await f.call("request_booking", BOOK)
    assert first.data is not None and later.data is not None and later.data["id"] != first.data["id"]
    assert len(set(keys(fake))) == 2
