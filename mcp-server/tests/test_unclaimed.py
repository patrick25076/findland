"""Forward-compatible: the FindLand app does not book unclaimed businesses yet (its doors answer canBook false), but
may later, reaching them by their own form, WhatsApp or a call. These tests pin our side for that day: we read the
optional fields it may send (claimed, reachBy/channel, a booking's channel and charged) and change nothing for a
door without them."""

from datetime import UTC, datetime
from typing import Any

import pytest

from findland_mcp.fixtures import FakeUpstream
from findland_mcp.tools import FindLand, text_answer
from findland_mcp.views import STEPS, booking_view, business_view

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
NORTHWIND = FakeUpstream().businesses["door-northwind-huskies"]


def door(**more: Any) -> dict[str, Any]:
    return {**NORTHWIND, "doorId": "door-apukka", "name": "Apukka Resort", **more}


def ask(bid: str = "door-apukka") -> dict[str, Any]:
    return {"business_id": bid, "what": "Husky safari", "when": "2026-12-04T10:00", "party_size": 2, "guest_name": "Aino"}


async def test_an_old_shape_door_behaves_exactly_as_before() -> None:
    f = FindLand(FakeUpstream(), clock=lambda: NOW)
    env = await f.call("request_booking", ask("door-northwind-huskies"))
    assert env.data is not None
    assert [s["label"] for s in env.data["steps"]] == list(STEPS)
    assert env.data["say"] == "Waiting for the owner."
    assert (env.data["channel"], env.data["claimed"], env.data["charged"]) == (None, None, None)
    biz = await f.call("get_business", {"id": "door-northwind-huskies"})
    assert biz.say == "Northwind Husky Farm in Rovaniemi takes requests through FindLand."


@pytest.mark.parametrize(
    ("channel", "label", "said", "reach"),
    [
        ("form", "Form sent", "Sent to Apukka Resort through their booking form.", "Requests reach them through their own booking form."),
        ("whatsapp", "WhatsApp sent", "Sent to Apukka Resort by WhatsApp.", "Requests reach them by WhatsApp."),
        ("call", "Called", "Called Apukka Resort with the request.", "Requests reach them by a phone call."),
    ],
)
async def test_an_unclaimed_door_is_booked_in_three_steps_through_its_channel(channel: str, label: str, said: str, reach: str) -> None:
    fake = FakeUpstream([door(_claimed=False, claimed=False, reachBy=channel)])
    f = FindLand(fake, clock=lambda: NOW)
    biz = await f.call("get_business", {"id": "door-apukka"})
    assert biz.data is not None and biz.data["bookable"] is True and biz.data["reach_by"] == channel
    assert reach in text_answer(biz)
    sent = await f.call("request_booking", ask())
    assert sent.ok and sent.data is not None
    assert [s["label"] for s in sent.data["steps"]] == ["Asked", label, "Yes"]
    assert [s["on"] for s in sent.data["steps"]] == [True, True, False]
    assert sent.data["say"] == said and said in text_answer(sent)
    assert sent.data["charged"] is False
    yes = await f.call("get_booking", {"id": sent.data["id"]})
    assert yes.data is not None and yes.data["status"] == "confirmed" and yes.data["say"] == "Apukka Resort said yes."
    assert all(s["on"] for s in yes.data["steps"]) and yes.data["final"] is True
    for text in (text_answer(biz), text_answer(sent), text_answer(yes)):
        assert "claim" not in text.lower()


def test_bookable_is_only_what_the_door_says() -> None:
    claimed_but_off = business_view({**door(claimed=True), "canBook": False}, now=NOW)
    unclaimed_on = business_view({**door(claimed=False), "canBook": True}, now=NOW)
    assert claimed_but_off["bookable"] is False and unclaimed_on["bookable"] is True


async def test_a_missing_rule_is_not_a_refusal_for_an_unclaimed_door() -> None:
    fake = FakeUpstream([door(_claimed=False, claimed=False, reachBy="form", limits=None, facts=[])])
    env = await FindLand(fake, clock=lambda: NOW).call("request_booking", {**ask(), "party_size": 30, "area": "Kemi"})
    assert env.ok, env.say


def test_a_booking_channel_beats_the_door_and_an_unknown_one_is_ignored() -> None:
    v = booking_view(
        {"bookingId": "b", "doorId": "d", "status": "sent_to_owner", "channel": "whatsapp"}, door(claimed=False, reachBy="form")
    )
    assert v["channel"] == "whatsapp" and v["steps"][1]["label"] == "WhatsApp sent"
    odd = booking_view({"bookingId": "b", "doorId": "d", "status": "sent_to_owner", "channel": "pigeon"}, NORTHWIND)
    assert odd["channel"] is None and odd["say"] == "Waiting for the owner."
