"""The card preview at `/preview`: a page that plays the host for every card kind.

Each sample is a real tool call through our own call path against the
sample businesses (`fixtures.FakeUpstream`), sent through the server's own `result()`, so the wire shape is the real
one. Each card sits in an `<iframe sandbox="allow-scripts">` (no same-origin, as in a real host) with the text a
host without cards reads beside it. The host script answers `ui/initialize`, sends the tool input and result,
sizes the frame from `size-changed`, and answers the card's own calls: `get_booking` with the booking's next
status (so the dateline can be seen moving), `ui/message` and `ui/update-model-context` by logging them.

`uv run python -m findland_mcp.preview out.html` writes the page to a file.
"""

import asyncio
import html
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Final

from findland_mcp import cards
from findland_mcp.feeds import Feeds
from findland_mcp.fixtures import FakeUpstream
from findland_mcp.server import result
from findland_mcp.tools import TOOLS, FindLand
from findland_mcp.townnow import FakeLive, FakeSky

NOW: Final = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
FRI_9: Final = "2026-12-04T09:00"

STYLE: Final = """:root{--night:#06080D;--frost:#EEF2F6;--stone:#8A94A6;--line:rgba(238,242,246,.08);color-scheme:dark}
body{margin:0;background:var(--night);color:var(--frost);font:15px/22px system-ui,-apple-system,sans-serif}
main{max-width:1180px;margin:0 auto;padding:32px 16px 64px}
h1{font:800 34px/40px system-ui,sans-serif;letter-spacing:-.035em;margin:0}p{color:var(--stone);max-width:70ch}
.bar{display:flex;gap:8px;align-items:center;margin:16px 0 8px;flex-wrap:wrap}
button{font:500 13px/18px system-ui;padding:6px 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--frost);cursor:pointer}
button[aria-pressed=true]{border-color:var(--frost)}
section{display:grid;grid-template-columns:minmax(0,640px) minmax(0,1fr);gap:16px 32px;padding:32px 0;border-top:1px solid var(--line)}
@media (max-width:900px){section{grid-template-columns:1fr}}
h2{grid-column:1/-1;margin:0;font:600 14px/18px system-ui;color:var(--stone)}h2 code{color:var(--frost)}
.col{max-width:640px}.narrow .col{max-width:390px}.wide .col{max-width:900px}.wide section{grid-template-columns:1fr}
iframe{width:100%;height:0;border:0;display:block;background:transparent}
.log{font:11px/16px ui-monospace,monospace;color:var(--stone);margin-top:8px;overflow-wrap:anywhere}
pre{margin:0;white-space:pre-wrap;font:12px/18px ui-monospace,monospace;color:var(--stone);background:#0B0F16;border:1px solid var(--line);border-radius:10px;padding:12px;align-self:start;overflow-wrap:anywhere}"""

HOST: Final = r"""(function () {
  var docs = JSON.parse(document.getElementById("docs").textContent);
  var samples = JSON.parse(document.getElementById("samples").textContent);
  var frames = [], theme = "dark";
  function context() { return { theme: theme, displayMode: "inline", availableDisplayModes: ["inline"], containerDimensions: { maxWidth: 640 }, locale: "en-GB", timeZone: "Europe/Helsinki", platform: "web" }; }
  var main = document.querySelector("main");
  samples.forEach(function (s) {
    var sec = document.createElement("section"), h = document.createElement("h2"), left = document.createElement("div");
    left.className = "col";
    h.textContent = s.title + " · "; var code = document.createElement("code"); code.textContent = s.tool; h.appendChild(code);
    var f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-scripts"); f.setAttribute("title", s.title);
    var log = document.createElement("div"); log.className = "log"; log.textContent = "waiting for ui/initialize";
    var pre = document.createElement("pre"); pre.textContent = "What a host without cards reads:\n\n" + s.text;
    left.appendChild(f); left.appendChild(log); sec.appendChild(h); sec.appendChild(left); sec.appendChild(pre); main.appendChild(sec);
    frames.push({ frame: f, sample: s, log: log, steps: [], polled: 0 });
    f.srcdoc = docs[s.doc];
  });
  function send(target, m) { m.jsonrpc = "2.0"; target.postMessage(m, "*"); }
  function step(f, text) { f.steps.push(text); f.log.textContent = "host: " + f.steps.slice(-6).join(" · "); }
  window.addEventListener("message", function (e) {
    var f = frames.filter(function (x) { return x.frame.contentWindow === e.source; })[0], m = e.data;
    if (!f || !m || m.jsonrpc !== "2.0") return;
    if (m.method === "ui/initialize") {
      step(f, "ui/initialize");
      send(e.source, { id: m.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "findland-preview", version: "1" }, hostCapabilities: { openLinks: {}, serverTools: {} }, hostContext: context() } });
    } else if (m.method === "ui/notifications/initialized") {
      step(f, "initialized");
      send(e.source, { method: "ui/notifications/tool-input", params: { arguments: f.sample.args } });
      send(e.source, { method: "ui/notifications/tool-result", params: f.sample.result });
      step(f, "tool-result sent");
    } else if (m.method === "ui/notifications/size-changed") {
      f.frame.style.height = m.params.height + "px";
      f.steps = f.steps.filter(function (t) { return t.indexOf("size ") !== 0; }); step(f, "size " + m.params.height + " px");
    } else if (m.method === "ui/open-link") {
      step(f, "open-link " + m.params.url); send(e.source, { id: m.id, result: {} });
    } else if (m.method === "tools/call" && m.params.name === "get_booking") {
      var next = (f.sample.follow || [])[f.polled++];
      step(f, "tools/call get_booking" + (next ? "" : " (no change)"));
      send(e.source, { id: m.id, result: next || f.sample.result });
    } else if (m.method === "ui/message") {
      step(f, "message: " + m.params.content[0].text); send(e.source, { id: m.id, result: {} });
    } else if (m.method === "ui/update-model-context") {
      step(f, "model told: " + m.params.content[0].text); send(e.source, { id: m.id, result: {} });
    } else if (m.id != null) {
      send(e.source, { id: m.id, error: { code: -32601, message: "Method not found" } });
    }
  });
  document.querySelectorAll("button[data-theme]").forEach(function (b) {
    b.addEventListener("click", function () {
      theme = b.getAttribute("data-theme");
      document.querySelectorAll("button[data-theme]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      document.documentElement.style.colorScheme = theme;
      frames.forEach(function (f) { send(f.frame.contentWindow, { method: "ui/notifications/host-context-changed", params: { theme: theme } }); });
    });
  });
  document.querySelectorAll("button[data-width]").forEach(function (b) {
    b.addEventListener("click", function () {
      document.body.classList.toggle("narrow", b.getAttribute("data-width") === "390");
      document.body.classList.toggle("wide", b.getAttribute("data-width") === "900");
      document.querySelectorAll("button[data-width]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    });
  });
})();"""


def _wire(env: Any) -> dict[str, Any]:
    wire: dict[str, Any] = result(env).model_dump(mode="json", by_alias=True, exclude_none=True)
    return wire


async def samples() -> list[dict[str, Any]]:
    """Each sample: title, tool, card kind, arguments, the wire result, the text, and for a booking the answers its
    card gets when it follows itself."""
    fake = FakeUpstream()
    app = FindLand(fake, clock=lambda: NOW, live=FakeLive(), sky=FakeSky(), feeds=Feeds.fake())
    out: list[dict[str, Any]] = []

    async def take(title: str, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        env = await app.call(tool, args, client="preview")
        wire = _wire(env)
        kind = TOOLS[tool].card or "booking"
        s = {"title": title, "tool": tool, "doc": kind, "args": args, "result": wire, "text": wire["content"][0]["text"]}
        out.append(s)
        return s

    await take("Comparison", "find_businesses", {"query": "husky safari", "town": "Rovaniemi", "when": FRI_9, "party_size": 2})
    await take(
        "Comparison, a long name and a business not yet on FindLand", "find_businesses", {"query": "leaking pipe", "town": "Helsinki"}
    )
    await take("Comparison, nothing matches", "find_businesses", {"query": "ice hotel", "town": "Inari"})
    await take("Business, bookable", "get_business", {"id": "door-northwind-huskies"})
    await take("Business, not reachable yet", "get_business", {"id": "door-pohjolan-lampo"})
    booking = await take(
        "Booking, sent to the owner (the card follows it: watch the dots)",
        "request_booking",
        {"business_id": "door-northwind-huskies", "what": "Husky safari, 2 hours", "when": FRI_9, "party_size": 2, "guest_name": "Aino"},
    )
    bid = booking["result"]["structuredContent"]["data"]["id"]
    follow = []
    for _ in range(3):
        follow.append(_wire(await app.call("get_booking", {"id": bid}, client="preview")))
    booking["follow"] = follow
    out.append({**booking, "title": "Booking, booked", "result": follow[-1], "text": follow[-1]["content"][0]["text"], "follow": []})
    offered = await take(
        "Booking, the owner offers another time (watch: the card follows it)",
        "request_booking",
        {"business_id": "door-kaamos-putki", "what": "Leaking pipe repair", "when": FRI_9, "party_size": 1, "guest_name": "Aino"},
    )
    oid = offered["result"]["structuredContent"]["data"]["id"]
    offered["follow"] = [_wire(await app.call("get_booking", {"id": oid}, client="preview"))]
    await take(
        "Booking, refused by the owner",
        "request_booking",
        {"business_id": "door-lumi-lvi", "what": "Pipe and leak repair", "when": "2026-12-04T11:00", "party_size": 1, "guest_name": "Aino"},
    )
    await take(
        "Refusal, outside the owner's hours (checked before anything is sent)",
        "request_booking",
        {"business_id": "door-revontuli-sauna", "what": "Riverside smoke sauna", "when": FRI_9, "party_size": 2, "guest_name": "Aino"},
    )
    await take(
        "Refusal, not bookable through FindLand",
        "request_booking",
        {"business_id": "door-aurora-sleds", "what": "Husky sled ride", "when": FRI_9, "party_size": 2, "guest_name": "Aino"},
    )
    await take("Aurora tonight, a question: no businesses, no prices", "aurora_outlook", {"nights": 3})
    await take("Rovaniemi right now: road camera, daylight, trains", "town_now", {})
    await take(
        "A plan for the stay: day by day, live prices, free places",
        "plan_weekend",
        {"arrival": "2026-12-05T16:00", "departure": "2026-12-06T18:00", "people": 2},
    )
    await take("Travellers say: tips with their sources", "local_tips", {"question": "is a husky safari worth the money", "topic": "husky"})
    await take("Weather and daylight for the days ahead", "local_conditions", {"days": 3})
    await take("Getting there: flights, trains, the airport bus", "get_there", {"origin": "London", "date": "2026-12-10", "people": 2})
    await take("Free outdoor places on a map", "find_outdoor_places", {"query": "lean-to", "town": "Rovaniemi", "limit": 5})
    await take("Levi right now: its own road camera, daylight, the next train into Kolari", "town_now", {"place": "Levi"})
    await take("What's on in the coming days", "whats_on", {"days": 7})
    await take("Sights nearby on a map", "sights_near", {"near": "centre"})
    await take("National parks and reserves", "nature_near", {})
    await take("The next city bus", "bus_route", {"origin": "centre", "destination": "Santa Claus Village"})
    await take("Coach and train between towns", "coach_route", {"origin": "Rovaniemi", "destination": "Levi"})
    await take("Ski areas near a resort", "ski_areas", {"near": "Levi"})
    await take("Ice on lakes and rivers (a reading, never a promise)", "ice_near", {})
    await take("How busy a town is in a month", "town_busy", {"town": "Rovaniemi", "month": 12})
    await take("Refusal, a bad argument", "get_business", {"id": "not a valid id!"})
    return out


def render(title: str, intro_html: str, shown: list[dict[str, Any]], extra_html: str = "") -> str:
    """A page that plays the host for `shown` samples. `intro_html` and `extra_html` are trusted markup."""
    docs = {k: cards.html(k) for k in cards.KINDS}
    return (
        "<!doctype html>\n<html lang=en>\n<head>\n<meta charset=utf-8>\n"
        "<meta name=viewport content='width=device-width,initial-scale=1'>\n"
        f"<title>{html.escape(title)}</title>\n<style>{STYLE}</style>\n</head>\n<body>\n<main>\n"
        f"<h1>{html.escape(title)}</h1>\n<p>{intro_html}</p>\n{extra_html}"
        '<div class="bar"><button data-theme="dark" aria-pressed="true">Night host</button>'
        '<button data-theme="light" aria-pressed="false">Day host</button>'
        '<button data-width="640" aria-pressed="true">640 px</button><button data-width="390" aria-pressed="false">390 px</button>'
        '<button data-width="900" aria-pressed="false">900 px</button></div>\n'
        "</main>\n"
        f'<script id="docs" type="application/json">{cards.script_json(docs)}</script>\n'
        f'<script id="samples" type="application/json">{cards.script_json(shown)}</script>\n'
        f"<script>\n{HOST}\n</script>\n</body>\n</html>\n"
    )


def sample_of(title: str, tool: str, args: dict[str, Any], env: Any) -> dict[str, Any]:
    wire = _wire(env)
    return {
        "title": title,
        "tool": tool,
        "doc": TOOLS[tool].card or "booking",
        "args": args,
        "result": wire,
        "text": wire["content"][0]["text"],
    }


async def page() -> str:
    return render(
        "FindLand cards",
        "Each card as this server serves it, in a sandboxed frame. This page plays the host: it answers "
        "<code>ui/initialize</code>, sends the tool result and sizes the frame from the card's own size report. "
        "Beside each card is the text a host without cards reads. Every sample is a real call through the server's "
        f"call path, against the sample businesses on the {html.escape('.example')} domain, so each says sample data.",
        await samples(),
    )


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("cards-preview.html")
    out.write_text(asyncio.run(page()), encoding="utf-8")


if __name__ == "__main__":
    main()
