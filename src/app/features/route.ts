import { TOOLS_ALL, TOOLS_PASS, TOOLS_PUBLIC } from "@/site/figures";
// findland.app/features: the product, running. The top is Rovaniemi right now from two live tools (town_now and
// aurora_outlook, read in the browser by /features/features.js), then the questions with their real cards, every
// tool on a turning ring (/features/warp.js), the ways in for agents, and owners. Card pictures are FindLand's own cards, one light WebP each.
import { ADD_TO_CLAUDE, icon, page } from "@/edition-site/shell";

const ASKS: { id: string; tab: string; ask: string; tools: string[]; points: string[]; w: number; h: number; alt: string }[] = [
  { id: "list", tab: "Husky safari", ask: "Husky safari for two on Friday?", tools: ["find_businesses"], points: ["Up to five places that fit, best first", "Each with Ask the owner", "Places are never sold"], w: 730, h: 274, alt: "A FindLand card: two husky safaris in Rovaniemi for Friday 9:00, each with an Ask the owner button." },
  { id: "business", tab: "One business", ask: "Tell me about Northwind.", tools: ["get_business", "ask_business"], points: ["Offers, prices and hours", "Every fact linked to its page", "Free times from the calendar"], w: 735, h: 507, alt: "A FindLand card: Northwind Husky Farm with its offers, prices and hours, each fact linked to the page it was read from, and free times." },
  { id: "booked", tab: "Book it", ask: "Book it.", tools: ["request_booking", "get_booking"], points: ["The owner is asked the way they work", "The yes comes back to this chat", "The cancel window, in writing"], w: 730, h: 274, alt: "A FindLand card: booked for Friday 4 December at 9:00, with the steps asked, sent, yes, window and credit." },
  { id: "aurora", tab: "Aurora", ask: "Will we see the aurora tonight?", tools: ["aurora_outlook"], points: ["Tonight’s chance and the best hours", "A live aurora map", "Dark spots near Rovaniemi"], w: 850, h: 1246, alt: "A FindLand card: tonight very good, clear from 02:00 to 05:00, a live aurora map over Finland and three dark spots near Rovaniemi." },
  { id: "town", tab: "Right now", ask: "What is it like there now?", tools: ["town_now"], points: ["The Santa Claus Village road camera", "Air and road temperature, snow depth", "Daylight and the next trains in"], w: 850, h: 1145, alt: "A FindLand card: Rovaniemi now, the Santa Claus Village road camera, air and road temperature, daylight and the next trains in." },
  { id: "plan", tab: "Weekend", ask: "Plan our weekend.", tools: ["plan_weekend"], points: ["A plan for each day", "Live prices and free places", "A Book button on every line"], w: 850, h: 704, alt: "A FindLand card: a two-day plan for Rovaniemi with an aurora tour and a husky safari, prices, free places and Book buttons." },
  { id: "trip", tab: "Getting there", ask: "Fly us in from London.", tools: ["get_there"], points: ["The cheapest and the fastest flight", "Prices with a Book button", "Day and night trains from Helsinki"], w: 850, h: 929, alt: "A FindLand card: the cheapest and the fastest flight from London to Rovaniemi with prices and Book buttons, and the trains from Helsinki." },
];

// Every tool: its short name on the page and one plain line. The live list from /features/tools adds any tool that
// is not here yet, so a new tool shows up without a change to this file.
const TOOLS: [string, string, string, "book" | "trip"][] = [
  ["find_businesses", "Find who fits", "Up to five businesses that fit what you asked, best first. Places are never sold.", "book"],
  ["recommend", "The best pick for you", "The best pick for this traveller, a cheaper one and a different kind, each with the reason.", "book"],
  ["get_business", "Facts with their sources", "Everything about one business, each fact with its link and the time it was read.", "book"],
  ["ask_business", "Ask the website", "One question answered from the business’s own website, read now.", "book"],
  ["check_availability", "Look for free places", "Starts a check of free places in the operator’s own booking calendar.", "book"],
  ["get_availability", "Read the calendar", "The answer of that check: the free places for each time.", "book"],
  ["compare_offers", "Prices side by side", "Every listed price for one kind of tour, side by side, as each operator prints it.", "book"],
  ["price_outlook", "Is today’s price usual", "How a tour’s price moved over time, and whether today’s price is a usual one.", "book"],
  ["request_booking", "Ask the owner", "Asks the owner for the booking. The answer comes back to the same chat.", "book"],
  ["get_booking", "Follow the answer", "The booking’s status and the owner’s answer, as soon as it changes.", "book"],
  ["answer_offer", "Take another time", "Accepts or turns down another time the owner offered.", "book"],
  ["cancel_booking", "Cancel in time", "Cancels for the guest until the cancel window ends.", "book"],
  ["plan_weekend", "A plan for each day", "A day by day plan for up to 7 days, with live prices, free places and a link to book each line.", "trip"],
  ["get_there", "Flights and trains in", "The cheapest and the fastest flight to Rovaniemi, and the day and night trains from Helsinki.", "trip"],
  ["aurora_outlook", "The aurora tonight", "Tonight’s chance, the best hours, clouds, the moon, the live magnetic field and free dark spots.", "trip"],
  ["local_conditions", "Weather and what to wear", "The weather by day, what to wear, sunrise, sunset and public holidays.", "trip"],
  ["town_now", "Lapland right now", "Any of 20 Lapland towns now: the road camera, roads and weather, snow depth, daylight and the next trains.", "trip"],
  ["find_outdoor_places", "Trails, lean-tos, rinks", "Free trails, lean-tos, ski tracks and ice rinks from Finland’s national register, on a map.", "trip"],
  ["local_tips", "What travellers say", "What travellers and guide writers said, with sources and dates. Opinions, marked as opinions.", "trip"],
  ["aurora_spot", "Where to stand tonight", "The three best places near Rovaniemi to see the aurora right now, each with the reason.", "trip"],
  ["town_signals", "What matters right now", "What matters on the ground in Rovaniemi right now, each line with its source.", "trip"],
  ["whats_on", "What’s on", "Events in Rovaniemi on the coming days, with names, dates and a link to each.", "trip"],
  ["sights_near", "Sights nearby", "Museums, landmarks and viewpoints near you, nearest first, with credited photos.", "trip"],
  ["nature_near", "National parks", "National parks and nature reserves within reach, nearest first, on a map.", "trip"],
  ["bus_route", "City buses", "The next city buses between the centre, the station and Santa Claus Village.", "trip"],
  ["coach_route", "Coaches between towns", "The next coaches and trains between Lapland towns, like Rovaniemi to Levi, with changes and operators.", "trip"],
  ["ski_areas", "Ski areas", "Downhill runs, lifts and ski trails near a Lapland resort, on a map. As mapped, not today’s openings.", "trip"],
  ["ice_near", "Ice thickness", "The latest measured ice on lakes and rivers near a town, with the day it was measured. Never a safety promise.", "trip"],
  ["town_busy", "How busy, by month", "Hotel nights, how full the rooms are and the average room price, month by month.", "trip"],
];
const GROUP = { book: "Find and book", trip: "Plan the trip" } as const;


const WAYS: [string, string, string][] = [
  ["MCP", "Streamable HTTP, no sign in", "https://mcp.findland.app/mcp"],
  ["OpenAPI", "GET /v1/{tool}, open CORS", "https://mcp.findland.app/openapi.json"],
  ["WebMCP", "On this page, for browser agents", "/edition/webmcp.js"],
  ["A2A", "Agent card, A2UI answers", "https://mcp.findland.app/.well-known/agent-card.json"],
  ["AG-UI", "Event stream for front ends", "https://mcp.findland.app/ag-ui"],
  ["MCP Registry", "server.json", "https://mcp.findland.app/server.json"],
  ["Signed tools", "Ed25519 tool list", "https://mcp.findland.app/.well-known/findland-tools.json"],
  ["llms.txt", "and agents.md", "/llms.txt"],
];

const OWNERS: [string, string, string][] = [
  ["find", "Free to be found", "Read from your own website."],
  ["phone", "Answer your way", "Phone link, call, form, email or booking link."],
  ["watch", "Your rules", "Your hours, your party size, on or off."],
  ["paid", "€3 a booking", "2% up to €8 over €150. First 5 free."],
];

const BODY = `    <link rel="stylesheet" href="/features/features.css">
    <section class="page-head ft-hero" aria-labelledby="ft-title"><div class="wrap ft-hero-grid">
      <div class="ft-hero-copy">
        <h1 id="ft-title">Everything FindLand can do.</h1>
        <p class="lede">${TOOLS_ALL} tools in your AI assistant (${TOOLS_PUBLIC} for everyone, ${TOOLS_PASS} for the Findland Pass and the team), from a husky safari in Rovaniemi to the ski areas of Levi. The picture is one of them, running now.</p>
        <div class="mcp-url"><code id="mcp-url">https://<wbr>mcp.findland.app/mcp</code><button class="button bright small" type="button" id="copy-mcp" aria-label="Copy the address">Copy</button></div>
        <div class="ft-cta"><a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add to Claude</a><a class="button ghost" href="/connect">Add to ChatGPT</a></div>
      </div>
      <figure class="ft-live" data-live-frame aria-label="Rovaniemi right now, read by FindLand's town_now and aurora_outlook tools">
        <img class="ft-cam" data-live-cam alt="The live road camera on Road 4 at Santa Claus Village, Rovaniemi" width="1280" height="720" decoding="async" fetchpriority="high">
        <img class="ft-cam-fallback" src="/features/card-town.webp" alt="A FindLand card: Rovaniemi now, with the Santa Claus Village road camera, temperatures, daylight and trains in" width="850" height="1145" loading="lazy">
        <span class="ft-live-tag"><i aria-hidden="true"></i>Live<span data-live="at"></span></span>
        <span class="ft-live-tool">town_now · aurora_outlook</span>
        <ul class="ft-live-facts">
          <li><b data-live="temp">&nbsp;</b><span>Air</span></li>
          <li><b data-live="daylight">&nbsp;</b><span>Daylight</span></li>
          <li><b data-live="train">&nbsp;</b><span data-live="trainfrom">Next train in</span></li>
          <li><b data-live="aurora">&nbsp;</b><span>Aurora tonight</span></li>
        </ul>
      </figure>
    </div></section>

    <section class="story ft-dd-s" aria-labelledby="ft-asks"><div class="wrap">
      <div class="ft-tools-head"><h2 id="ft-asks">Ask it like a friend.</h2><p class="ft-note">Northwind and Aurora Sleds are sample businesses.</p></div>
      <div class="ft-dd-bar"><div class="ft-dd-tabs" role="tablist" aria-label="Questions"><span class="ft-dd-pill" aria-hidden="true"></span>${ASKS.map(
        (a, i) =>
          `<button type="button" role="tab" id="ft-ask-${a.id}" aria-controls="ft-card-${a.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${a.tab}</button>`,
      ).join("")}</div></div>
      <div class="ft-dd-stage">${ASKS.map(
        (a, i) =>
          `<div class="ft-dd-panel" role="tabpanel" id="ft-card-${a.id}" aria-labelledby="ft-ask-${a.id}"${i === 0 ? "" : " data-off"}>
          <div class="ft-dd-copy">
            <p class="ft-dd-n">${String(i + 1).padStart(2, "0")} <span>/ ${String(ASKS.length).padStart(2, "0")}</span></p>
            <q>${a.ask}</q>
            <ul>${a.points.map((t) => `<li>${t}</li>`).join("")}</ul>
            <p class="ft-dd-tools">${a.tools.map((t) => `<code>${t}</code>`).join("")}</p>
          </div>
          <div class="ft-dd-pic"><img src="/features/card-${a.id}.webp" width="${a.w}" height="${a.h}" loading="${i === 0 ? "eager" : "lazy"}" decoding="async" alt="${a.alt}"></div>
        </div>`,
      ).join("")}</div>
    </div></section>

    <section class="story ft-w-s" aria-labelledby="ft-tools">
      <div class="wrap ft-tools-head"><h2 id="ft-tools">${TOOLS_ALL} tools, one address.</h2><p class="ft-legend"><span class="book">Find and book</span><span class="trip">Plan the trip</span></p></div>
      <div class="ft-w" data-warp tabindex="0" role="region" aria-roledescription="carousel" aria-label="FindLand tools. Use the arrow keys to turn.">
        <canvas aria-hidden="true"></canvas>
        <div class="ft-w-flat" aria-hidden="true"><b data-x="num">01</b><span data-x="flatlabel">${TOOLS[0][1]}</span></div>
      </div>
      <div class="wrap">
        <div class="ft-w-nav"><button class="ft-w-prev" type="button" aria-label="Previous tool">←</button><ol class="ft-w-index" aria-label="All tools">${TOOLS.map(
          ([n, label], i) => `<li><button type="button" data-i="${i}" aria-label="${label}"${i === 0 ? ' aria-current="true"' : ""}>${String(i + 1).padStart(2, "0")}</button></li>`,
        ).join("")}</ol><button class="ft-w-next" type="button" aria-label="Next tool">→</button></div>
        <div class="ft-x-panel" id="ft-x-panel" aria-live="polite">
          <div class="ft-x-top">
            <p class="ft-x-kind"><span class="chip on" data-x="group">${GROUP[TOOLS[0][3]]}</span><code class="ft-x-name" data-x="name">${TOOLS[0][0]}</code></p>
            <h3 data-x="label">${TOOLS[0][1]}</h3>
            <p class="ft-x-line" data-x="line">${TOOLS[0][2]}</p>
            <div class="ft-x-inputs" data-x="inputs"></div>
          </div>
          <div class="ft-x-run">
            <p class="ft-x-req" data-x="req"><span>GET</span>/v1/find_businesses?query=husky+safari&amp;town=Rovaniemi</p>
            <button class="button bright small" type="button" data-x="run">Run it live</button>
          </div>
          <div class="ft-x-out" data-x="out" hidden><p class="ft-x-say" data-x="say"></p><p class="ft-x-meta" data-x="meta"></p></div>
        </div>
      </div>
      <script type="application/json" id="ft-tools-data">${JSON.stringify(TOOLS.map(([name, label, line, group]) => ({ name, label, line, group }))).replace(/</g, "\\u003c")}</script>
    </section>

    <section class="story" aria-labelledby="ft-dev"><div class="wrap ft-dev-grid">
      <div>
        <h2 id="ft-dev">Any agent, any way in.</h2>
        <div class="ft-term" aria-live="polite">
          <p class="ft-term-q"><span>GET</span>mcp.findland.app/v1/aurora_outlook</p>
          <p class="ft-term-a" data-live="say">Reading tonight’s aurora…</p>
          <p class="ft-term-meta" data-live="saymeta">200 · application/json</p>
        </div>
      </div>
      <ul class="ft-ways">${WAYS.map(([k, v, u]) => `<li><a href="${u}"><b>${k}</b><span>${v}</span></a></li>`).join("")}</ul>
    </div></section>

    <section class="story" aria-labelledby="ft-owners"><div class="wrap">
      <div class="ft-tools-head"><h2 id="ft-owners">For business owners.</h2><a class="ft-link" href="/owners">Find your business ${icon("arrow")}</a></div>
      <ul class="ft-owners">${OWNERS.map(([i, t, d]) => `<li>${icon(i)}<b>${t}</b><span>${d}</span></li>`).join("")}</ul>
    </div></section>

    <section class="story page-cta" aria-label="Next"><div class="wrap">
      <div class="page-cta-row"><a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a><a class="button ghost" href="/connect">All the steps</a></div>
      <p class="ft-credits">Live data: Fintraffic Digitraffic (CC BY 4.0), NOAA Space Weather Prediction Center, Finnish Meteorological Institute (CC BY 4.0), MET Norway, Lipas, OpenStreetMap, Kiwi.com, Wikivoyage (CC BY-SA 4.0), Digitransit (CC BY 4.0), SYKE and Metsähallitus (CC BY 4.0), OpenSkiMap (ODbL), Visit Finland and Statistics Finland (CC BY 4.0), Wikidata (CC0), Wikimedia Commons (each photo with its author and licence), Visit Rovaniemi events (names, dates and links only), Finland’s business register (PRH), and each business’s own website, read by Keenable.</p>
    </div></section>`;

export function GET() {
  return page({
    path: "/features",
    title: `FindLand features: ${TOOLS_ALL} tools to find, book and plan a stay in Rovaniemi from your AI assistant`,
    description:
      `Everything FindLand does, running live: Rovaniemi right now, the aurora tonight, the cards your assistant shows, all ${TOOLS_ALL} tools, and every way an agent can connect (MCP, OpenAPI, WebMCP, A2A, AG-UI).`,
    body: BODY,
    scripts: ["/features/warp.js", "/features/features.js"],
  });
}
