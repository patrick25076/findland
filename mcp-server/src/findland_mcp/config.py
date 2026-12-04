"""Settings, read from the environment in this one module and checked once at start: a bad value stops the server
with the variable's name, never its value. The FindLand app's MCP is public today; an optional bearer for it
(`FINDLAND_UPSTREAM_TOKEN`) is only ever sent to it. The receipt signing key (`FINDLAND_RECEIPT_KEY`) is only handed
to the signer. Neither is ever logged."""

import base64
import binascii
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Final
from urllib.parse import urlsplit

DEFAULT_UPSTREAM: Final = "https://findland.app/api/mcp"
VERSION: Final = "0.1.0"
HOST: Final = re.compile(r"[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:(\d{1,5}|\*))?")


class ConfigError(Exception):
    """A setting that cannot be used. The message names the variable, never its value."""


@dataclass(frozen=True)
class Settings:
    # The one public address assistants connect to. Never read from a request's Host (kit rule 9).
    public_url: str = "http://localhost:8080"
    # Other names the server answers to (a custom domain beside the Railway one). Hosts only, no scheme.
    extra_hosts: tuple[str, ...] = ()
    upstream_url: str = DEFAULT_UPSTREAM
    # Timeouts nest, outermost longest: one upstream read or write < the tool handler < the host's deadline.
    read_timeout: float = 10.0
    write_timeout: float = 20.0
    handler_timeout: float = 50.0
    # `fixture` answers from the built-in sample businesses and never calls the FindLand app.
    fixture: bool = False
    # Read-only (the owner's decision, 5 December): no tool that books, cancels or starts a booking run is offered or
    # run; finding and showing stay. On unless FINDLAND_READ_ONLY=0.
    read_only: bool = True
    upstream_token: str | None = field(default=None, repr=False)
    # The FindLand app's MCP_PROXY_KEY, sent as x-findland-proxy-key so the app knows the calls are ours (sec1).
    proxy_key: str | None = field(default=None, repr=False)
    # Base64 of a 32-byte Ed25519 seed for receipts. Unset: a key is made at start (ephemeral) and said so.
    receipt_key: str | None = field(default=None, repr=False)
    # Digitransit's subscription key for bus_route (DIGITRANSIT_KEY). Unset: bus_route says the planner is off.
    transit_key: str | None = field(default=None, repr=False)
    # A JSON-lines file receipts are kept in, so a restart keeps them (a Railway volume). Unset: memory only.
    receipts_path: str | None = None
    # Tool calls that reach the FindLand app, per client IP per minute, and for everyone together.
    tool_rate: float = 60.0
    tool_total: float = 600.0
    # /listing lookups (each can make the FindLand app read a website), per client IP per minute, and in total.
    listing_rate: float = 6.0
    listing_total: float = 60.0
    # Finnish public data on a business (aura.py): the register entry and the forecast, through Aura.
    public_data: bool = True
    aura_url: str = "https://aura.futuai.fi/mcp"
    public_data_wait: float = 4.0

    @property
    def host(self) -> str:
        return urlsplit(self.public_url).netloc

    def public_view(self) -> dict[str, object]:
        """What may be logged: never the token or the key."""
        return {
            "public_url": self.public_url,
            "extra_hosts": list(self.extra_hosts),
            "upstream": urlsplit(self.upstream_url).netloc,
            "fixture": self.fixture,
            "read_only": self.read_only,
            "token": bool(self.upstream_token),
            "proxy_key": bool(self.proxy_key),
            "receipt_key": "set" if self.receipt_key else "ephemeral",
            "receipts_path": bool(self.receipts_path),
            "tool_rate": self.tool_rate,
            "listing_rate": self.listing_rate,
            "public_data": self.public_data,
            "transit_key": bool(self.transit_key),
        }


def _url(name: str, value: str) -> str:
    u = urlsplit(value)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise ConfigError(f"{name} must be an http(s) URL.")
    return value.rstrip("/")


def _number(env: Mapping[str, str], name: str, default: float) -> float:
    raw = env.get(name)
    if not raw:
        return default
    try:
        value = float(raw)
    except ValueError:
        raise ConfigError(f"{name} must be a number.") from None
    if value <= 0:
        raise ConfigError(f"{name} must be above zero.")
    return value


def _flag(env: Mapping[str, str], name: str, *, default: bool = False) -> bool:
    raw = env.get(name, "").strip().lower()
    if raw == "":
        return default
    if raw in ("0", "false", "no", "off"):
        return False
    if raw in ("1", "true", "yes", "on"):
        return True
    raise ConfigError(f"{name} must be 1 or 0.")


def _seed(env: Mapping[str, str]) -> str | None:
    raw = env.get("FINDLAND_RECEIPT_KEY") or None
    if raw is None:
        return None
    try:
        ok = len(base64.b64decode(raw, validate=True)) == 32
    except (binascii.Error, ValueError):
        ok = False
    if not ok:
        raise ConfigError("FINDLAND_RECEIPT_KEY must be the base64 of a 32-byte Ed25519 seed.")
    return raw


def from_env(env: Mapping[str, str] | None = None) -> Settings:
    env = os.environ if env is None else env
    railway = env.get("RAILWAY_PUBLIC_DOMAIN", "").strip()
    public = env.get("FINDLAND_PUBLIC_URL") or (f"https://{railway}" if railway else "http://localhost:8080")
    extra = [h.strip().lower() for h in env.get("FINDLAND_ALLOWED_HOSTS", "").split(",") if h.strip()]
    if railway:
        extra.append(railway.lower())  # the Railway domain always works, even beside a custom one
    if not all(HOST.fullmatch(h) for h in extra):
        raise ConfigError("FINDLAND_ALLOWED_HOSTS must list host names, comma separated, with no scheme or path.")
    settings = Settings(
        public_url=_url("FINDLAND_PUBLIC_URL", public),
        extra_hosts=tuple(dict.fromkeys(extra)),
        upstream_url=_url("FINDLAND_UPSTREAM_MCP", env.get("FINDLAND_UPSTREAM_MCP", DEFAULT_UPSTREAM)),
        read_timeout=_number(env, "FINDLAND_READ_TIMEOUT", 10),
        write_timeout=_number(env, "FINDLAND_WRITE_TIMEOUT", 20),
        handler_timeout=_number(env, "FINDLAND_HANDLER_TIMEOUT", 50),
        fixture=_flag(env, "FINDLAND_FIXTURE"),
        read_only=_flag(env, "FINDLAND_READ_ONLY", default=True),
        upstream_token=env.get("FINDLAND_UPSTREAM_TOKEN") or None,
        proxy_key=env.get("FINDLAND_PROXY_KEY") or None,
        receipt_key=_seed(env),
        transit_key=(env.get("DIGITRANSIT_KEY") or "").strip() or None,
        receipts_path=env.get("FINDLAND_RECEIPTS_PATH") or None,
        tool_rate=_number(env, "FINDLAND_TOOL_RATE", 60),
        tool_total=_number(env, "FINDLAND_TOOL_TOTAL", 600),
        listing_rate=_number(env, "FINDLAND_LISTING_RATE", 6),
        listing_total=_number(env, "FINDLAND_LISTING_TOTAL", 60),
        public_data=_flag(env, "FINDLAND_PUBLIC_DATA", default=True),
        aura_url=_url("FINDLAND_AURA_MCP", env.get("FINDLAND_AURA_MCP", "https://aura.futuai.fi/mcp")),
        public_data_wait=_number(env, "FINDLAND_PUBLIC_DATA_WAIT", 4),
    )
    if max(settings.read_timeout, settings.write_timeout) >= settings.handler_timeout:
        raise ConfigError("FINDLAND_HANDLER_TIMEOUT must be longer than the read and write timeouts.")
    return settings
