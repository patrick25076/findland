"""Onboarding preview: an owner pastes their website and sees the card assistants will show for their business.

Read-only. It asks the FindLand app's find_businesses for the site's name (that app builds a business's profile
from its website with Keenable, each fact with its source) and keeps only the business whose own website is on the
same host. Nothing is claimed or changed here; claiming is the FindLand app's.

`GET /listing?site=https://...` draws the business card the way a host does, with the text beside it.
"""

import html
import math
import re
import time
import uuid
from typing import Any, Final
from urllib.parse import urlsplit

from starlette.requests import Request
from starlette.responses import HTMLResponse, Response
from starlette.routing import Route

from findland_mcp import preview
from findland_mcp.contracts import Envelope, Mode
from findland_mcp.limits import Cache, Limiter, client_ip
from findland_mcp.log import REQUEST_ID, emit
from findland_mcp.tools import FindLand, business_sentence
from findland_mcp.upstream import DEADLINE, Failed
from findland_mcp.views import business_view, line, made_up, sample

MAX_SITE: Final = 300
HOST: Final = re.compile(r"(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}")
CACHE_SECONDS: Final = 600
_TLDS: Final = {"fi", "com", "net", "org", "eu", "example", "www", "io", "app"}


def host_of(site: str) -> str | None:
    """The host of a website address: an http(s) URL, or a bare name like `yourbusiness.fi`. None for anything
    else: another scheme, a user or password in it, an IP address, spaces, or a name without a dot."""
    site = site.strip()
    if not site or len(site) > MAX_SITE or re.search(r"\s", site):
        return None
    if "://" not in site:
        site = "https://" + site
    try:
        u = urlsplit(site)
        port = u.port
    except ValueError:
        return None
    if u.scheme not in ("http", "https") or u.username or u.password or port not in (None, 80, 443):
        return None
    host = (u.hostname or "").lower().removeprefix("www.")
    if not HOST.fullmatch(host) or re.fullmatch(r"[0-9.]+", host):
        return None
    return host


def query_of(host: str) -> str:
    """The words a search finds the business by: its host without the domain endings, dashes as spaces."""
    words = [w for w in re.split(r"[.-]", host) if w and w not in _TLDS]
    return " ".join(words) or host


async def listing(app: FindLand, site: str) -> Envelope | None | Failed:
    """The business whose website is `site`, as get_business shows it; None when FindLand has no such business.
    One lookup with its own id and deadline, logged as one line like a tool call."""
    host = host_of(site)
    if host is None:
        return None
    started = time.monotonic()
    rid = f"req_{uuid.uuid4().hex[:16]}"
    token, deadline = REQUEST_ID.set(rid), DEADLINE.set(started + app.handler_timeout - 1)
    outcome = "error"
    try:
        got = await app.upstream.call("find_businesses", {"query": query_of(host)}, write=False)
        if isinstance(got, Failed):
            return got
        if got.is_error:  # an error is never read as "not on FindLand"
            return Failed("unavailable", "tool error")
        found = await _match(app, got.data.get("businesses"), host, rid)
        outcome = "found" if found else "not_found"
        return found
    finally:
        emit("listing.looked_up", {"outcome": outcome, "ms": round((time.monotonic() - started) * 1000)})
        REQUEST_ID.reset(token)
        DEADLINE.reset(deadline)


async def _match(app: FindLand, found: Any, host: str, rid: str) -> Envelope | None:
    """The business among `found` whose own website is on `host`, with its business register entry."""
    for b in found if isinstance(found, list) else []:
        if isinstance(b, dict) and host_of(str(b.get("website") or "")) == host:
            name, town = line(b.get("name"), 80), line(b.get("town"), 60)
            extra = await app.public_facts(name, town, None, check_register=not made_up(b))
            view = business_view(b, now=app.clock(), extra=extra)
            mode: Mode = "fixture" if app.upstream.mode == "fixture" or sample(b) else "live"
            return Envelope(ok=True, type="business", mode=mode, say=business_sentence(view), data=view, request_id=rid)
    return None


FORM: Final = (
    '<form method="get" action="/listing" style="display:flex;gap:8px;margin:16px 0;flex-wrap:wrap">'
    '<input name="site" value="{value}" placeholder="https://yourbusiness.fi" aria-label="Your website" '
    'style="flex:1;min-width:220px;height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(238,242,246,.14);'
    'background:transparent;color:#EEF2F6;font:15px system-ui">'
    '<button style="height:44px;padding:0 20px;border-radius:999px;border:0;background:#EEF2F6;color:#06080D;font:600 15px system-ui">Show my card</button>'
    "</form>"
)


def routes(app: FindLand, limiter: Limiter) -> list[Route]:
    """`limiter` bounds lookups per client IP and in total; answers are kept `CACHE_SECONDS` per host, so the same
    site asked again does not reach the FindLand app. A failed read is never kept."""
    cache: Cache[Envelope | None] = Cache(seconds=CACHE_SECONDS)

    async def page(request: Request) -> Response:
        site = request.query_params.get("site", "")[: MAX_SITE + 1]
        form = FORM.replace("{value}", html.escape(site[:MAX_SITE], quote=True))
        if not site:
            return HTMLResponse(
                preview.render("Your card", "Paste your website to see the card assistants show for your business.", [], form)
            )
        host = host_of(site)
        if host is None:
            return HTMLResponse(
                preview.render("Your card", "That is not a website address. Paste one like https://yourbusiness.fi.", [], form),
                status_code=400,
            )
        hit, got = cache.get(host)
        if not hit:
            wait = limiter.wait(client_ip(request.headers, request.client.host if request.client else None))
            if wait:
                seconds = max(1, math.ceil(wait))
                text = f"Too many lookups right now. Try again in {seconds} seconds."
                return HTMLResponse(preview.render("Your card", text, [], form), status_code=429, headers={"Retry-After": str(seconds)})
            fresh = await listing(app, host)
            if isinstance(fresh, Failed):
                text = "FindLand could not be read just now. Try again in a minute."
                return HTMLResponse(preview.render("Your card", text, [], form), status_code=503, headers={"Retry-After": "60"})
            cache.put(host, fresh)
            got = fresh
        if got is None:
            return HTMLResponse(preview.render("Your card", f"{html.escape(host)} is not on FindLand yet.", [], form))
        shown = [preview.sample_of("As assistants show it", "get_business", {"id": (got.data or {}).get("id")}, got)]
        intro = "This is the card an assistant shows for your business, from your own website, each fact with its source."
        return HTMLResponse(preview.render("Your card", intro, shown, form))

    return [Route("/listing", page, methods=["GET"])]
