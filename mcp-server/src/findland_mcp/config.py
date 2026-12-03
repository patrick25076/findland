"""Settings, read from the environment in this one module. The FindLand app's MCP is public today; an optional bearer
for it (`FINDLAND_UPSTREAM_TOKEN`) is read here and only ever sent to it. The receipt signing key
(`FINDLAND_RECEIPT_KEY`) is read here and only handed to the signer. Neither is ever logged."""

import os
from dataclasses import dataclass, field
from typing import Final
from urllib.parse import urlsplit

DEFAULT_UPSTREAM: Final = "https://findland.app/api/mcp"
VERSION: Final = "0.1.0"


@dataclass(frozen=True)
class Settings:
    # The one public address, set here and never read from a request's Host (kit rule 9).
    public_url: str = "http://localhost:8080"
    upstream_url: str = DEFAULT_UPSTREAM
    # Timeouts nest, outermost longest: one upstream read or write < the tool handler < the host's deadline.
    read_timeout: float = 25.0
    write_timeout: float = 25.0
    handler_timeout: float = 50.0
    # `fixture` answers from the built-in sample businesses and never calls the FindLand app.
    fixture: bool = False
    upstream_token: str | None = field(default=None, repr=False)
    # Base64 of a 32-byte Ed25519 seed for receipts. Unset: a key is made at start (ephemeral) and said so.
    receipt_key: str | None = field(default=None, repr=False)

    @property
    def host(self) -> str:
        return urlsplit(self.public_url).netloc

    def public_view(self) -> dict[str, object]:
        """What may be logged: never the token."""
        return {
            "public_url": self.public_url,
            "upstream": urlsplit(self.upstream_url).netloc,
            "fixture": self.fixture,
            "token": bool(self.upstream_token),
            "receipt_key": "set" if self.receipt_key else "ephemeral",
        }


def from_env() -> Settings:
    env = os.environ
    public = env.get("FINDLAND_PUBLIC_URL") or (
        f"https://{env['RAILWAY_PUBLIC_DOMAIN']}" if env.get("RAILWAY_PUBLIC_DOMAIN") else "http://localhost:8080"
    )
    return Settings(
        public_url=public.rstrip("/"),
        upstream_url=env.get("FINDLAND_UPSTREAM_MCP", DEFAULT_UPSTREAM),
        read_timeout=float(env.get("FINDLAND_READ_TIMEOUT", "25")),
        write_timeout=float(env.get("FINDLAND_WRITE_TIMEOUT", "25")),
        handler_timeout=float(env.get("FINDLAND_HANDLER_TIMEOUT", "50")),
        fixture=env.get("FINDLAND_FIXTURE", "") in ("1", "true", "yes"),
        upstream_token=env.get("FINDLAND_UPSTREAM_TOKEN") or None,
        receipt_key=env.get("FINDLAND_RECEIPT_KEY") or None,
    )
