"""Rate limits and the cache in front of the FindLand app."""

from datetime import UTC, datetime

import httpx

from findland_mcp.config import Settings
from findland_mcp.contracts import Code
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.limits import Cache, Limiter, client_ip
from findland_mcp.main import app
from findland_mcp.tools import FindLand

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)


class Clock:
    def __init__(self) -> None:
        self.t = 1000.0

    def __call__(self) -> float:
        return self.t


def test_a_caller_gets_its_burst_then_waits_then_refills() -> None:
    clock = Clock()
    lim = Limiter(per_minute=6, burst=2, total_per_minute=1000, clock=clock)
    assert [lim.wait("a"), lim.wait("a")] == [0.0, 0.0]
    assert lim.wait("a") == 10.0  # one token every 10 s at 6 a minute
    assert lim.wait("b") == 0.0  # another caller has its own bucket
    clock.t += 10
    assert lim.wait("a") == 0.0


def test_the_total_limit_refuses_everyone_and_charges_no_one() -> None:
    clock = Clock()
    lim = Limiter(per_minute=100, burst=5, total_per_minute=8, clock=clock)  # total burst 2
    assert [lim.wait("a"), lim.wait("b")] == [0.0, 0.0]
    assert lim.wait("c") > 0
    clock.t += 60
    assert lim.wait("c") == 0.0


def test_the_client_ip_comes_from_x_real_ip_never_x_forwarded_for() -> None:
    assert client_ip({"x-real-ip": "203.0.113.9", "x-forwarded-for": "1.2.3.4"}, "10.0.0.1") == "203.0.113.9"
    assert client_ip({"x-forwarded-for": "1.2.3.4"}, "10.0.0.1") == "10.0.0.1"


def test_the_cache_forgets_after_its_time() -> None:
    clock = Clock()
    cache: Cache[str | None] = Cache(seconds=60, clock=clock)
    cache.put("a", None)
    assert cache.get("a") == (True, None)
    clock.t += 61
    assert cache.get("a") == (False, None)


async def test_a_tool_call_over_the_limit_is_refused_and_nothing_is_sent() -> None:
    fake = FakeUpstream()
    findland = FindLand(fake, clock=lambda: NOW, limiter=Limiter(per_minute=1, burst=1, total_per_minute=100, clock=Clock()))
    assert (await findland.call("get_business", {"id": "door-northwind-huskies"}, caller="1.1.1.1")).ok
    sent = len(fake.calls)
    env = await findland.call("get_business", {"id": "door-northwind-huskies"}, caller="1.1.1.1")
    assert env.refusal is not None and env.refusal.code == Code.RATE_LIMITED
    assert env.refusal.next_step.hint == "Wait 60 seconds, then call again."
    assert len(fake.calls) == sent
    assert (await findland.call("get_business", {"id": "door-northwind-huskies"}, caller="2.2.2.2")).ok


async def test_listing_checks_the_address_caches_it_and_refuses_on_overload() -> None:
    fake = FakeUpstream()
    a = app(Settings(public_url="http://localhost:8080", fixture=True, listing_rate=1, listing_total=100), upstream=fake)
    async with a.router.lifespan_context(a), httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://localhost:8080") as h:
        for bad in ("javascript:alert(1)", "ftp://x.example", "https://user:pw@x.example", "http://10.0.0.1/", "not a site", "x" * 400):
            assert (await h.get("/listing", params={"site": bad})).status_code == 400, bad
        assert fake.calls == []
        first = await h.get("/listing", params={"site": "https://northwind-huskies.example"})
        again = await h.get("/listing", params={"site": "northwind-huskies.example/safaris"})
        assert first.status_code == again.status_code == 200 and len(fake.calls) == 1  # the second is from the cache
        over = await h.get("/listing", params={"site": "revontuli-sauna.example"})
        assert over.status_code == 429 and int(over.headers["retry-after"]) > 0 and "Too many lookups" in over.text
        assert len(fake.calls) == 1
