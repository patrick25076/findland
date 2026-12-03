"""Onboarding preview: an owner pastes their website and sees the card assistants will show for their business.

Read-only. It asks the FindLand app's find_businesses for the site's name (that app builds a business's profile
from its website with Keenable, each fact with its source) and keeps only the business whose own website is on the
same host. Nothing is claimed or changed here; claiming is the FindLand app's.

`GET /listing?site=https://...` draws the business card the way a host does, with the text beside it.
"""

import html
import re
from typing import Final
from urllib.parse import urlsplit

from starlette.requests import Request
from starlette.responses import HTMLResponse, Response
from starlette.routing import Route

from findland_mcp import preview
from findland_mcp.contracts import Envelope, Mode
from findland_mcp.tools import FindLand, business_sentence
from findland_mcp.upstream import Failed
from findland_mcp.views import business_view, sample

MAX_SITE: Final = 300
_TLDS: Final = {"fi", "com", "net", "org", "eu", "example", "www", "io", "app"}


def host_of(site: str) -> str | None:
    site = site.strip()[:MAX_SITE]
    if not re.match(r"^https?://", site):
        site = "https://" + site
    host = (urlsplit(site).hostname or "").lower().removeprefix("www.")
    return host if re.fullmatch(r"[a-z0-9.-]{3,253}", host) and "." in host else None


def query_of(host: str) -> str:
    """The words a search finds the business by: its host without the domain endings, dashes as spaces."""
    words = [w for w in re.split(r"[.-]", host) if w and w not in _TLDS]
    return " ".join(words) or host


async def listing(app: FindLand, site: str) -> Envelope | None | Failed:
    """The business whose website is `site`, as get_business shows it; None when FindLand has no such business."""
    host = host_of(site)
    if host is None:
        return None
    got = await app.upstream.call("find_businesses", {"query": query_of(host)}, write=False)
    if isinstance(got, Failed):
        return got
    found = got.data.get("businesses")
    for b in found if isinstance(found, list) else []:
        if isinstance(b, dict) and host_of(str(b.get("website") or "")) == host:
            view = business_view(b, now=app.clock())
            mode: Mode = "fixture" if app.upstream.mode == "fixture" or sample(b) else "live"
            return Envelope(ok=True, type="business", mode=mode, say=business_sentence(view), data=view, request_id="onboarding")
    return None


FORM: Final = (
    '<form method="get" action="/listing" style="display:flex;gap:8px;margin:16px 0;flex-wrap:wrap">'
    '<input name="site" value="{value}" placeholder="https://yourbusiness.fi" aria-label="Your website" '
    'style="flex:1;min-width:220px;height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(238,242,246,.14);'
    'background:transparent;color:#EEF2F6;font:15px system-ui">'
    '<button style="height:44px;padding:0 20px;border-radius:999px;border:0;background:#EEF2F6;color:#06080D;font:600 15px system-ui">Show my card</button>'
    "</form>"
)


def routes(app: FindLand) -> list[Route]:
    async def page(request: Request) -> Response:
        site = request.query_params.get("site", "")[:MAX_SITE]
        form = FORM.replace("{value}", html.escape(site, quote=True))
        if not site:
            return HTMLResponse(
                preview.render("Your card", "Paste your website to see the card assistants show for your business.", [], form)
            )
        got = await listing(app, site)
        if isinstance(got, Failed):
            return HTMLResponse(
                preview.render("Your card", "FindLand could not be read just now. Try again in a minute.", [], form), status_code=503
            )
        if got is None:
            host = html.escape(host_of(site) or site)
            return HTMLResponse(preview.render("Your card", f"{host} is not on FindLand yet.", [], form))
        shown = [preview.sample_of("As assistants show it", "get_business", {"id": (got.data or {}).get("id")}, got)]
        intro = "This is the card an assistant shows for your business, from your own website, each fact with its source."
        return HTMLResponse(preview.render("Your card", intro, shown, form))

    return [Route("/listing", page, methods=["GET"])]
