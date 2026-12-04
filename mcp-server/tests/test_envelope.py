"""Every answer has one shape: a sentence-led text, the envelope as JSON text, structuredContent; refusals are values."""

import json
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest

from findland_mcp.contracts import Code
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.server import result
from findland_mcp.tools import FindLand
from findland_mcp.upstream import Failed, HttpUpstream

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
FRI_9 = "2026-12-04T09:00"
BOOK: dict[str, Any] = {
    "business_id": "door-northwind-huskies",
    "what": "Husky safari",
    "when": FRI_9,
    "party_size": 2,
    "guest_name": "Aino",
}


def app(fake: FakeUpstream | None = None) -> FindLand:
    return FindLand(fake or FakeUpstream(), clock=lambda: NOW)


async def test_the_wire_shape_is_sentence_json_and_structured_content() -> None:
    env = await app().call("find_businesses", {"query": "husky safari", "town": "Rovaniemi", "when": FRI_9, "party_size": 2})
    wire = result(env).model_dump(mode="json", by_alias=True, exclude_none=True)
    text, block = wire["content"][0]["text"], wire["content"][1]["text"]
    assert text.splitlines()[0].startswith("Found 2 businesses. First: Northwind Husky Farm")
    for machine in ("Mode:", "Bookable now", "sourced fact", "Facts only", "claimed"):
        assert machine not in text  # plain sentences only; those stay in structuredContent
    assert json.loads(block) == wire["structuredContent"]
    s = wire["structuredContent"]
    assert (s["ok"], s["type"], s["mode"]) == (True, "comparison", "fixture")
    assert wire["isError"] is False
    first = s["data"]["results"][0]
    assert first["facts"][0]["source"].startswith("https://") and first["facts"][0]["read_at"]
    assert "source: https://northwind-huskies.example/safaris" in text


async def test_a_bad_argument_is_refused_by_field_name_never_by_value() -> None:
    fake = FakeUpstream()
    env = await app(fake).call("get_business", {"id": "SECRET VALUE <script>"})
    assert not env.ok and env.refusal is not None
    assert env.refusal.code == Code.INPUT_INVALID
    assert "Field: id." in env.refusal.reason
    assert "SECRET" not in json.dumps(env.model_dump())
    assert fake.calls == []  # nothing was sent
    extra = await app(fake).call("get_business", {"id": "x", "admin": True})
    assert extra.refusal is not None and "admin" in extra.refusal.reason


async def test_an_unknown_id_is_not_found_and_never_echoed() -> None:
    env = await app().call("get_business", {"id": "door-nope"})
    assert env.refusal is not None and env.refusal.code == Code.NOT_FOUND
    assert "door-nope" not in env.say


async def test_refusals_come_from_a_closed_list_with_a_next_step() -> None:
    env = await app().call("request_booking", {**BOOK, "business_id": "door-pohjolan-lampo"})
    assert env.refusal is not None and env.refusal.code in {c.value for c in Code}
    assert env.refusal.code == Code.NOT_BOOKABLE
    assert env.refusal.next_step.hint == "Contact them yourself for now."
    assert "claimed" not in env.say and "Facts only" not in env.say and "door" not in env.say


async def test_a_booking_follows_the_owners_answer() -> None:
    fake = FakeUpstream()
    findland = app(fake)
    sent = await findland.call("request_booking", BOOK)
    assert sent.ok and sent.type == "booking" and sent.data is not None
    assert sent.data["status"] == "sent_to_owner" and [s["on"] for s in sent.data["steps"]] == [True, True, False, False, False]
    assert sent.data["business"]["name"] == "Northwind Husky Farm"
    assert "guest_name" not in json.dumps(sent.data) and "Aino" not in json.dumps(sent.data)
    bid = sent.data["id"]
    seen = [(await findland.call("get_booking", {"id": bid})).data["status"] for _ in range(3)]  # type: ignore[index]
    assert seen == ["confirmed", "in_window", "charged"]
    again = await findland.call("request_booking", BOOK)  # booked and paid: asking again is a new request
    assert again.data is not None and again.data["id"] != bid and again.data["status"] == "sent_to_owner"
    keys = [c[1]["idempotencyKey"] for c in fake.calls if c[0] == "request_booking"]
    assert keys[0].startswith("fl-") and keys[0] == keys[1] != keys[2]  # replayed once, then sent with a new key


async def test_a_refused_booking_still_draws_its_card() -> None:
    env = await app().call("request_booking", {**BOOK, "business_id": "door-lumi-lvi", "when": "2026-12-04T11:00", "party_size": 1})
    assert not env.ok and env.refusal is not None and env.refusal.code == Code.BOOKING_REFUSED
    assert env.data is not None and env.data["tone"] == "no" and "already full" in env.data["say"]


@pytest.mark.parametrize(
    ("kind", "tool", "code"),
    [
        ("unavailable", "find_businesses", Code.UPSTREAM_UNAVAILABLE),
        ("unknown", "request_booking", Code.OUTCOME_UNKNOWN),
        ("unavailable", "request_booking", Code.UPSTREAM_UNAVAILABLE),
        ("rejected", "get_booking", Code.UPSTREAM_REFUSED),
    ],
)
async def test_an_upstream_failure_is_a_refusal_that_says_what_happened(kind: Any, tool: str, code: Code) -> None:
    fake = FakeUpstream()
    findland = app(fake)
    args: dict[str, Any] = {"query": "husky"} if tool == "find_businesses" else {"id": "bk-1"}
    if tool == "request_booking":
        args = BOOK
        await findland.call("get_business", {"id": BOOK["business_id"]})  # warm: the next call is the write
        original = fake.call

        async def fail_write(t: str, a: Any, *, write: bool) -> Any:
            return Failed(kind, "x") if write else await original(t, a, write=write)

        fake.call = fail_write  # type: ignore[method-assign,assignment]
    else:
        fake.fail_next = Failed(kind, "x")
    env = await findland.call(tool, args)
    assert env.refusal is not None and env.refusal.code == code
    assert env.say.startswith("Refused:")


def _rpc(result: dict[str, Any], rid: int = 1) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": rid, "result": result}


async def test_the_client_reads_sse_and_retries_a_read_once_on_a_transport_error() -> None:
    seen: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        seen.append(body["id"])
        if len(seen) == 1:
            raise httpx.ConnectError("refused")
        payload = _rpc({"content": [{"type": "text", "text": "{}"}], "structuredContent": {"count": 0, "businesses": []}}, body["id"])
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, text=f"event: message\ndata: {json.dumps(payload)}\n\n")

    up = HttpUpstream("https://up.example/mcp", transport=httpx.MockTransport(handler))
    got = await up.call("find_businesses", {"query": "x"}, write=False)
    assert len(seen) == 2 and not isinstance(got, Failed) and got.data == {"count": 0, "businesses": []}


async def test_a_write_is_never_retried_and_a_lost_answer_is_unknown() -> None:
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        raise httpx.ReadError("reset")

    up = HttpUpstream("https://up.example/mcp", transport=httpx.MockTransport(handler))
    got = await up.call("request_booking", {}, write=True)
    assert calls == 1 and isinstance(got, Failed) and got.kind == "unknown"


async def test_the_circuit_opens_after_three_failures() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503)

    up = HttpUpstream("https://up.example/mcp", transport=httpx.MockTransport(handler))
    for _ in range(3):
        await up.call("get_door", {}, write=False)
    got = await up.call("get_door", {}, write=False)
    assert isinstance(got, Failed) and got.detail == "circuit open"


async def test_each_upstream_call_is_one_log_line(monkeypatch: pytest.MonkeyPatch) -> None:
    from findland_mcp import upstream as up_module

    lines: list[tuple[str, dict[str, Any]]] = []
    monkeypatch.setattr(up_module, "emit", lambda event, attrs=None: lines.append((event, dict(attrs or {}))))
    tries = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal tries
        tries += 1
        if tries == 1:
            raise httpx.ConnectError("refused")
        return httpx.Response(200, json=_rpc({"structuredContent": {"ok": 1}, "content": []}, json.loads(request.content)["id"]))

    up = HttpUpstream("https://up.example/mcp", transport=httpx.MockTransport(handler))
    await up.call("get_door", {"doorId": "secret-arg"}, write=False)
    assert len(lines) == 1
    event, attrs = lines[0]
    assert event == "upstream.call" and attrs["service"] == "findland-app" and attrs["tool"] == "get_door"
    assert attrs["outcome"] == "ok" and attrs["tries"] == 2 and isinstance(attrs["ms"], int)
    assert "secret-arg" not in json.dumps(attrs)


async def test_the_same_key_with_other_arguments_is_refused_and_the_same_request_replays() -> None:
    fake = FakeUpstream()
    findland = app(fake)
    first = await findland.call("request_booking", {**BOOK, "idempotency_key": "guest-key-0001"})
    replay = await findland.call("request_booking", {**BOOK, "idempotency_key": "guest-key-0001"})
    assert first.data is not None and replay.data is not None and first.data["id"] == replay.data["id"]
    other = await findland.call("request_booking", {**BOOK, "party_size": 3, "idempotency_key": "guest-key-0001"})
    assert other.refusal is not None and other.refusal.code == Code.KEY_REUSED
    assert len([c for c in fake.calls if c[0] == "request_booking"]) == 2  # the reused key never reached the owner


async def test_a_booking_request_never_gets_a_guessed_time() -> None:
    env = await app().call("request_booking", {**BOOK, "when": "Friday morning"})
    assert not env.ok and env.refusal is not None and env.refusal.code == "INPUT_INVALID"
    assert "when" in env.say  # the assistant asks the traveller for the exact time
