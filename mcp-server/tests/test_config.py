"""Settings come from the environment once, are checked at start, and never echo a value."""

import base64

import httpx
import pytest

from findland_mcp.config import ConfigError, Settings, from_env
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.main import app


def test_a_railway_domain_works_without_code_changes() -> None:
    s = from_env({"RAILWAY_PUBLIC_DOMAIN": "findland-mcp.up.railway.app"})
    assert s.public_url == "https://findland-mcp.up.railway.app"
    custom = from_env({"FINDLAND_PUBLIC_URL": "https://mcp.findland.app", "RAILWAY_PUBLIC_DOMAIN": "x.up.railway.app"})
    assert custom.public_url == "https://mcp.findland.app" and custom.extra_hosts == ("x.up.railway.app",)


@pytest.mark.parametrize(
    ("env", "name"),
    [
        ({"FINDLAND_RECEIPT_KEY": "c2VjcmV0LXZhbHVl"}, "FINDLAND_RECEIPT_KEY"),
        ({"FINDLAND_PUBLIC_URL": "ftp://x"}, "FINDLAND_PUBLIC_URL"),
        ({"FINDLAND_TOOL_RATE": "fast"}, "FINDLAND_TOOL_RATE"),
        ({"FINDLAND_ALLOWED_HOSTS": "https://x.example/path"}, "FINDLAND_ALLOWED_HOSTS"),
        ({"FINDLAND_READ_TIMEOUT": "60"}, "FINDLAND_HANDLER_TIMEOUT"),
    ],
)
def test_a_bad_setting_stops_the_start_and_names_only_the_variable(env: dict[str, str], name: str) -> None:
    with pytest.raises(ConfigError) as e:
        from_env(env)
    assert name in str(e.value)
    for value in env.values():
        assert value not in str(e.value)


def test_a_good_receipt_key_is_kept() -> None:
    seed = base64.b64encode(bytes(range(32))).decode()
    assert from_env({"FINDLAND_RECEIPT_KEY": seed}).receipt_key == seed
    assert "receipt_key" in from_env({"FINDLAND_RECEIPT_KEY": seed}).public_view()
    assert seed not in str(from_env({"FINDLAND_RECEIPT_KEY": seed}).public_view())


async def test_extra_hosts_are_answered_and_others_refused() -> None:
    a = app(Settings(public_url="https://mcp.findland.app", extra_hosts=("x.up.railway.app",), fixture=True), upstream=FakeUpstream())
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    head = {"accept": "application/json, text/event-stream", "content-type": "application/json"}
    async with a.router.lifespan_context(a):
        for host, status in (("https://mcp.findland.app", 200), ("https://x.up.railway.app", 200), ("https://evil.example", 421)):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url=host) as h:
                assert (await h.post("/mcp", json=body, headers=head)).status_code == status, host
