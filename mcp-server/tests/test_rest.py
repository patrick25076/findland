"""The read tools as plain HTTP (OpenAPI + GET /v1/{tool}), server.json and the older A2A address."""

import httpx

from findland_mcp.config import Settings
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.main import app as service


async def test_openapi_lists_only_read_tools_and_a_get_runs_one() -> None:
    a = service(Settings(fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        spec = (await h.get("/openapi.json")).json()
        assert spec["openapi"] == "3.1.0" and "/v1/aurora_outlook" in spec["paths"] and "/v1/plan_weekend" in spec["paths"]
        assert not any(p in spec["paths"] for p in ("/v1/request_booking", "/v1/cancel_booking", "/v1/answer_offer"))
        got = await h.get("/v1/get_there", params={"origin": "London", "date": "2026-12-10", "people": "2"})
        assert got.status_code == 200 and got.json()["type"] == "trip" and got.headers["access-control-allow-origin"] == "*"
        plan = await h.get("/v1/plan_weekend", params={"arrival": "2026-12-05", "departure": "2026-12-06", "interests": "husky,sauna"})
        assert plan.status_code == 200 and plan.json()["ok"]
        bad = await h.get("/v1/get_there", params={"people": "2"})
        assert bad.status_code == 422 and bad.json()["refusal"]["code"] == "INPUT_INVALID"
        assert (await h.get("/v1/request_booking")).status_code == 404


async def test_server_json_and_the_older_agent_address() -> None:
    a = service(Settings(fixture=True), upstream=FakeUpstream())
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        entry = (await h.get("/server.json")).json()
        assert entry["remotes"] == [{"type": "streamable-http", "url": "http://localhost:8080/mcp"}] and len(entry["description"]) <= 100
        new, old = (await h.get("/.well-known/agent-card.json")).json(), (await h.get("/.well-known/agent.json")).json()
        assert new == old
