"""FindLand's cards: views of a tool's answer, for hosts that render MCP Apps (`ui://` resources).

One HTML document (`card.html`) draws every
kind: the comparison (find_businesses), the business (get_business) and the booking (request_booking,
cancel_booking). The card reads the envelope's `type`; the text answer stays complete for hosts without cards.

Checked against the MCP Apps spec 2026-01-26 (`io.modelcontextprotocol/ui`): a tool links
its card in `_meta.ui.resourceUri` (and the flat `ui/resourceUri` older SDKs read; `openai/outputTemplate` is
ChatGPT's alias); the card is served by `resources/read` as `text/html;profile=mcp-app`; `_meta.ui.prefersBorder`
is false because the card draws its own sheet. The only outside origin is the map tiles (OpenStreetMap's tile images),
declared in `_meta.ui.csp` and `openai/widgetCSP`.
Every address carries the version: a host that cached an older card asks for the new one, and any old version
is answered with the current document (ChatGPT kept the old address, 15 Nov).
"""

import json
import re
from pathlib import Path
from typing import Any, Final

from mcp import types

from findland_mcp.contracts import Kind

EXTENSION: Final = "io.modelcontextprotocol/ui"
MIME: Final = "text/html;profile=mcp-app"
VERSION: Final = 19
KINDS: Final[tuple[Kind, ...]] = (
    "comparison",
    "business",
    "booking",
    "aurora",
    "places",
    "now",
    "trip",
    "plan",
    "tips",
    "weather",
    "run",
    "pick",
    "spot",
    "slots",
    "price",
    "table",
    "answer",
    "board",
)
OLD: Final = re.compile(
    r"ui://findland/(comparison|business|booking|aurora|places|now|trip|plan|tips|weather|run|pick|spot|slots|price|table|answer|board)-v\d+\.html"
)
TEMPLATE: Final = (Path(__file__).parent / "card.html").read_text(encoding="utf-8")
SLOT: Final = '<script id="findland-card" type="application/json">{}</script>'
if TEMPLATE.count(SLOT) != 1:
    raise RuntimeError("card.html must hold exactly one findland-card slot")

TITLES: Final[dict[str, tuple[str, str]]] = {
    "comparison": ("Businesses that fit", "Up to five businesses in order of fit, each with its matching offer and an Ask button."),
    "business": ("One business", "Its facts in one paragraph with numbered sources, its offer with an Ask button, and times that fit."),
    "booking": ("The booking", "Where the request is: asked, sent, yes, window, credit; or why it was refused."),
    "aurora": (
        "The aurora tonight",
        "The chance of northern lights tonight, the best hours, cloud, darkness and moon, the next nights, and free dark spots on a map.",
    ),
    "places": ("Outdoor places", "Free public outdoor places on a map: trails, ski tracks, lean-tos, ice rinks, viewpoints."),
    "trip": (
        "Getting to Rovaniemi",
        "The cheapest and fastest flights with prices and booking links, the direct trains, and the airport bus.",
    ),
    "plan": ("A plan for the stay", "Day by day: tours with live prices and free places, food and sights, the weather, the cost."),
    "tips": ("Travellers say", "What travellers wrote on public pages, each tip with its sources and date."),
    "weather": ("Weather and daylight", "The days ahead: temperature, sun up, snow, what to wear."),
    "run": ("Booking for you", "A browser fills the business's own booking page, stops before sending, and books only on your yes."),
    "pick": ("Our pick", "Three picks side by side: best for you, cheaper, something different, each with why and a Book button."),
    "spot": ("Where to stand", "Three places to see the aurora from where you are: darkness, cloud, the way there and directions."),
    "slots": ("Free times", "One day at one business: free times as buttons, the price for the group, and Book on their site."),
    "price": ("Price over time", "What a tour cost before, from the operator's own page: the price now and a small history line."),
    "table": ("Prices across town", "Every business that sells one kind of tour, with its price per adult, cheapest first."),
    "answer": ("Their answer", "A business's own answer to one question, quoted from its page with the source."),
    "board": (
        "FindLand",
        "One card for many answers: a headline, tags, a map of numbered places, a list with links and credited photos, and the sources.",
    ),
    "now": ("Rovaniemi right now", "The live road camera at Santa Claus Village, the temperature, daylight and the next trains in."),
}
WAITING: Final = {
    "comparison": "Finding businesses.",
    "business": "Reading the business.",
    "booking": "Asking the owner.",
    "aurora": "Reading the sky.",
    "places": "Finding places.",
    "now": "Looking outside.",
    "trip": "Finding the way.",
    "plan": "Planning the days.",
    "tips": "Reading what travellers say.",
    "weather": "Reading the forecast.",
    "run": "Opening the booking page.",
    "pick": "Picking for you.",
    "spot": "Finding a dark place.",
    "slots": "Reading their calendar.",
    "price": "Reading past prices.",
    "table": "Comparing prices.",
    "answer": "Reading their pages.",
    "board": "Reading the sources.",
}


def uri(kind: str) -> str:
    return f"ui://findland/{kind}-v{VERSION}.html"


def tool_meta(kind: str | None, *, card_calls: bool = False) -> dict[str, Any] | None:
    """The card a tool's answers are drawn with. `card_calls`: the card itself calls this tool (get_booking, to follow
    a booking), so it is said both ways a host reads it: MCP Apps `ui.visibility` including "app" (the spec's
    default, written out) and ChatGPT's `openai/widgetAccessible` (which defaults to false)."""
    if kind is None:
        return None
    ui: dict[str, Any] = {"resourceUri": uri(kind)}
    meta: dict[str, Any] = {"ui": ui, "ui/resourceUri": uri(kind), "openai/outputTemplate": uri(kind)}
    if card_calls:
        ui["visibility"] = ["model", "app"]
        meta["openai/widgetAccessible"] = True
    return meta


# The map cards show OpenStreetMap's own tiles as plain images (credited on the map); nothing else is fetched.
# The "now" card shows Fintraffic's road camera picture the same way.
TILES: Final = ("https://tile.openstreetmap.org",)
CAMERAS: Final = ("https://weathercam.digitraffic.fi",)
FONTS: Final = ("https://findland.app",)  # Newsreader and Geist, the site's own text fonts
SPACE: Final = ("https://gibs.earthdata.nasa.gov",)  # NASA's night-time satellite tiles on the aurora map
PHOTOS: Final = ("https://upload.wikimedia.org",)  # Wikimedia Commons photos on the sights board, each credited
IMAGES: Final = TILES + CAMERAS + FONTS + SPACE + PHOTOS
FRAMES: Final = ("https://www.youtube-nocookie.com",)  # live cameras in the owners' own YouTube player, on a tap
CONTENT_META: Final = {
    "ui": {"prefersBorder": False, "csp": {"resourceDomains": list(IMAGES), "frameDomains": list(FRAMES)}},
    "openai/widgetCSP": {"connect_domains": [], "resource_domains": list(IMAGES), "frame_domains": list(FRAMES)},
}


def resource(kind: str) -> types.Resource:
    return types.Resource(
        uri=uri(kind),
        name=f"findland-{kind}",
        title=TITLES[kind][0],
        description=TITLES[kind][1],
        mime_type=MIME,
        _meta=CONTENT_META,
    )


def script_json(value: Any) -> str:
    """JSON that is safe inside a <script> element: no `<`, `>` or `&` can close it or open a comment."""
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def html(kind: str) -> str:
    config = {"kind": kind, "waiting": WAITING[kind], "version": VERSION}
    return TEMPLATE.replace(SLOT, f'<script id="findland-card" type="application/json">{script_json(config)}</script>')


def read(address: str) -> tuple[str, dict[str, Any]] | None:
    """The card at `address`; any version answers with the current document. None for an unknown address."""
    m = OLD.fullmatch(address)
    return (html(m.group(1)), CONTENT_META) if m else None
