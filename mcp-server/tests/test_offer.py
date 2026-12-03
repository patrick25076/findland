"""The owner's other time: the card shows it, the assistant answers it with answer_offer."""

from datetime import UTC, datetime

from findland_mcp.contracts import Code
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import FindLand

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
ASK = {"business_id": "door-kaamos-putki", "what": "Leaking pipe repair", "when": "2026-12-04T09:00", "party_size": 1, "guest_name": "Aino"}


async def offered(fake: FakeUpstream) -> tuple[FindLand, str]:
    app = FindLand(fake, clock=lambda: NOW)
    sent = await app.call("request_booking", ASK)
    assert sent.data is not None
    got = await app.call("get_booking", {"id": sent.data["id"]})
    assert got.data is not None and got.data["status"] == "counter_offer"
    assert got.data["owner_answer"]["other_label"] == "Fri 11:00" and got.data["say"] == "The owner offered Fri 11:00 instead."
    return app, sent.data["id"]


async def test_accepting_asks_the_owner_for_the_offered_time_once() -> None:
    fake = FakeUpstream()
    app, bid = await offered(fake)
    took = await app.call("answer_offer", {"id": bid, "accept": True})
    again = await app.call("answer_offer", {"id": bid, "accept": True})
    assert took.ok and took.data is not None and took.data["status"] == "sent_to_owner" and took.data["id"] != bid
    assert again.data is not None and again.data["id"] == took.data["id"]  # a second press never asks twice
    sent = [c[1] for c in fake.calls if c[0] == "request_booking"][1]
    assert sent["when"] == "2026-12-04T11:00" and sent["guestName"] == "Aino" and sent["partySize"] == 1


async def test_declining_sends_nothing() -> None:
    fake = FakeUpstream()
    app, bid = await offered(fake)
    before = len([c for c in fake.calls if c[2]])
    env = await app.call("answer_offer", {"id": bid, "accept": False})
    assert env.ok and env.data is not None and "Nothing was sent" in env.data["say"]
    assert len([c for c in fake.calls if c[2]]) == before


async def test_no_open_offer_is_refused() -> None:
    app = FindLand(FakeUpstream(), clock=lambda: NOW)
    sent = await app.call("request_booking", {**ASK, "business_id": "door-northwind-huskies", "party_size": 2})
    assert sent.data is not None
    env = await app.call("answer_offer", {"id": sent.data["id"], "accept": True})
    assert env.refusal is not None and env.refusal.code == Code.OFFER_CLOSED
