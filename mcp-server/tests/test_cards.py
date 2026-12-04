"""The card resources and the tools that link them, as the MCP Apps spec and the hosts need them."""

import pathlib
import re

import pytest

from findland_mcp import cards
from findland_mcp.server import listed_tools


def test_each_card_tool_links_a_versioned_card_with_both_keys() -> None:
    tools = {t.name: t for t in listed_tools()}
    want = {
        "find_businesses": "comparison",
        "get_business": "business",
        "request_booking": "booking",
        "get_booking": "booking",
        "answer_offer": "booking",
        "cancel_booking": "booking",
    }
    for name, kind in want.items():
        meta = tools[name].meta
        assert meta is not None
        uri = f"ui://findland/{kind}-v{cards.VERSION}.html"
        assert meta["ui"]["resourceUri"] == uri and meta["ui/resourceUri"] == uri
    assert tools["get_booking"].meta is not None and tools["get_booking"].meta["ui"]["resourceUri"].startswith("ui://findland/booking-v")
    assert tools["cancel_booking"].annotations is not None and tools["cancel_booking"].annotations.destructive_hint
    assert tools["find_businesses"].annotations is not None and tools["find_businesses"].annotations.read_only_hint


def test_the_resource_is_listed_and_read_with_the_mcp_app_mime() -> None:
    for kind in cards.KINDS:
        r = cards.resource(kind)
        assert r.mime_type == "text/html;profile=mcp-app" == cards.MIME
        assert r.meta == cards.CONTENT_META and r.meta["ui"]["prefersBorder"] is False
        assert r.meta["ui"]["csp"]["resourceDomains"] == r.meta["openai/widgetCSP"]["resource_domains"] == list(cards.IMAGES)
        assert r.meta["ui"]["csp"]["frameDomains"] == r.meta["openai/widgetCSP"]["frame_domains"] == list(cards.FRAMES)
        page, meta = cards.read(cards.uri(kind)) or ("", {})
        assert f'"kind":"{kind}"' in page and meta == cards.CONTENT_META


def test_an_old_version_answers_with_the_current_card_and_an_unknown_one_with_nothing() -> None:
    old = cards.read("ui://findland/booking-v0.html")
    assert old is not None and old[0] == cards.html("booking")
    assert cards.read("ui://findland/evil-v1.html") is None
    assert cards.read("ui://other/booking-v1.html") is None


def test_the_card_loads_only_the_declared_map_tiles_and_does_the_handshake() -> None:
    page = cards.html("business")
    assert not re.search(r"""<[^>]+(src|href)\s*=\s*["']https?://""", page)  # no outside file in the markup
    fonts = set(re.findall(r"@font-face\{[^}]*url\((https://[a-z.]+)/", page))
    assert fonts == set(cards.FONTS), fonts  # the only outside fonts are the site's own, declared in the CSP
    assert "@import" not in page and "<link" not in page and "fetch(" not in page and "XMLHttpRequest" not in page
    tile_hosts = set(re.findall(r'return "(https://[a-z.]+)/', page))
    assert tile_hosts == set(cards.TILES + cards.SPACE) == {"https://tile.openstreetmap.org", "https://gibs.earthdata.nasa.gov"}
    frame_hosts = set(re.findall(r'\.src = "(https://[a-z.-]+)/', page))
    assert frame_hosts == set(cards.FRAMES) == {"https://www.youtube-nocookie.com"}  # the only page a card frames
    for step in ("ui/initialize", "ui/notifications/initialized", "ui/notifications/size-changed", "ui/notifications/tool-result"):
        assert step in page
    assert '"2026-01-26"' in page


def test_injected_json_cannot_close_the_script() -> None:
    assert cards.script_json({"x": "</script><b>&"}) == '{"x":"\\u003c/script\\u003e\\u003cb\\u003e\\u0026"}'


def test_no_forbidden_word_reaches_a_card_or_a_tool() -> None:
    # The word list is local only (tests/forbidden_words.txt, gitignored): one word per line.
    words_file = pathlib.Path(__file__).with_name("forbidden_words.txt")
    if not words_file.exists():
        pytest.skip("no local forbidden_words.txt")
    text = cards.TEMPLATE + " ".join(t.description or "" for t in listed_tools())
    for word in filter(None, (w.strip() for w in words_file.read_text().splitlines())):
        assert word not in text


def test_every_tool_card_is_a_known_kind_with_its_own_renderer() -> None:
    from findland_mcp.tools import EXTRA_CARDS, TOOLS

    used = {t.card for t in TOOLS.values() if t.card} | set(EXTRA_CARDS.values())
    assert used <= set(cards.KINDS), used - set(cards.KINDS)
    render = re.search(r"var RENDER = \{([^}]*)\}", cards.TEMPLATE)
    assert render is not None
    drawn = set(re.findall(r"(\w+):", render.group(1)))
    assert set(cards.KINDS) <= drawn, set(cards.KINDS) - drawn  # each kind has its own drawing function
    assert set(cards.KINDS) == set(cards.TITLES) == set(cards.WAITING)
