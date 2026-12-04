"""A2UI surfaces, the AG-UI stream, the signed tool list and A2A answering every read tool."""

import base64
import json
from datetime import UTC, datetime

import httpx

from findland_mcp.agentui import a2ui_of, route_text
from findland_mcp.config import Settings
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.main import app as service
from findland_mcp.receipts import verify
from findland_mcp.tools import FindLand

NOW = datetime(2026, 12, 4, 10, 0, tzinfo=UTC)


def test_plain_word_rules_pick_one_read_tool() -> None:
    assert route_text("Will we see the northern lights tonight?", NOW) == ("aurora_outlook", {})
    assert route_text("How do I get there from London on the 10th?", NOW) == ("get_there", {"origin": "London"})
    assert route_text("Plan our weekend", NOW) == ("plan_weekend", {"arrival": "2026-12-05", "departure": "2026-12-06"})
    assert route_text("What is the weather like?", NOW) == ("local_conditions", {})
    assert route_text("Is a husky safari worth it?", NOW)[0] == "local_tips"
    assert route_text("husky safari", NOW) == ("find_businesses", {"query": "husky safari"})


async def test_a2ui_has_a_root_card_every_child_defined_and_https_buttons_only() -> None:
    env = await FindLand(FakeUpstream()).call("get_there", {"origin": "London", "date": "2026-12-10", "people": 2})
    update, begin = a2ui_of(env)
    comps = {c["id"]: c["component"] for c in update["surfaceUpdate"]["components"]}
    assert begin == {"beginRendering": {"surfaceId": "findland", "root": "root"}}
    assert all(child in comps for child in comps["column"]["Column"]["children"]["explicitList"])
    buttons = [c["Button"] for c in comps.values() if "Button" in c]
    assert buttons and all(b["action"]["context"][0]["value"]["literalString"].startswith("https://") for b in buttons)


async def test_ag_ui_streams_the_run_with_the_tool_call_the_answer_and_the_surface() -> None:
    a = service(Settings(fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        body = {
            "threadId": "t1",
            "runId": "r1",
            "messages": [{"id": "m1", "role": "user", "content": "Will we see the northern lights tonight?"}],
        }
        got = await h.post("/ag-ui", json=body)
        events = [json.loads(line[6:]) for line in got.text.splitlines() if line.startswith("data: ")]
        kinds = [e["type"] for e in events]
        assert kinds[0] == "RUN_STARTED" and kinds[-1] == "RUN_FINISHED"
        assert next(e for e in events if e["type"] == "TOOL_CALL_START")["toolCallName"] == "aurora_outlook"
        assert any(e["type"] == "CUSTOM" and e["name"] == "a2ui" for e in events)
        booked = await h.post("/ag-ui", json={"messages": [], "forwardedProps": {"tool": "request_booking", "args": {}}})
        assert "request_booking" not in booked.text  # writes never run here


async def test_the_tool_list_is_signed_and_the_signature_checks_out() -> None:
    a = service(Settings(fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        doc = (await h.get("/.well-known/findland-tools.json")).json()
        keys = (await h.get("/.well-known/findland-receipt-keys.json")).json()
        public = base64.b64decode(next(k["public"] for k in keys["keys"] if k["id"] == doc["keyId"]))
        signed = json.dumps(doc["tools"], sort_keys=True, separators=(",", ":")).encode()
        assert verify(public, signed, base64.b64decode(doc["signature"]))
        assert {t["name"] for t in doc["tools"]} >= {"plan_weekend", "request_booking"}


async def test_a2a_answers_a_question_with_the_right_tool_and_an_a2ui_surface() -> None:
    a = service(Settings(fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        msg = {"messageId": "m1", "role": "ROLE_USER", "parts": [{"text": "What is the weather like?"}]}
        got = (
            await h.post(
                "/a2a",
                json={"jsonrpc": "2.0", "id": 1, "method": "SendMessage", "params": {"message": msg}},
                headers={"a2a-version": "1.0"},
            )
        ).json()
        parts = got["result"]["message"]["parts"]
        assert parts[1]["data"]["skill"] == "local_conditions"
        assert any(p.get("mediaType") == "application/json+a2ui" for p in parts)
