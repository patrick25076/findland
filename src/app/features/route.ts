// findland.app/features: everything FindLand does, in one page. Each line names the connector tool behind it,
// read from the live tools list on 4 December 2026 (19 tools). Pictures are FindLand's own chat cards.
import { ADD_TO_CLAUDE, page } from "@/edition-site/shell";

type Row = { title: string; text: string; tools: string[] };

const rows = (items: Row[]) =>
  `<ul class="ft-rows">${items
    .map(
      (r) =>
        `<li data-reveal><h3>${r.title}</h3><p>${r.text}</p><span class="ft-tools">${r.tools.map((t) => `<span class="chip">${t}</span>`).join("")}</span></li>`,
    )
    .join("")}</ul>`;

const FIND: Row[] = [
  { title: "Find the right place", text: "Up to five businesses that fit what you asked, best first. Places in the results are never sold.", tools: ["find_businesses"] },
  { title: "Get a recommendation", text: "The best pick for you, a cheaper one and a different kind, each with the reason and its sources.", tools: ["recommend"] },
  { title: "Ask the business a question", text: "Pickup, children, what to wear: answered from the business’s own website, read now.", tools: ["ask_business"] },
  { title: "See free places", text: "Free times on a day, read from the operator’s own booking calendar.", tools: ["check_availability", "get_availability"] },
  { title: "Compare prices", text: "Every listed price for a husky safari, an aurora tour or a sauna, side by side, and whether today’s price is usual.", tools: ["compare_offers", "price_outlook"] },
  { title: "Book and follow the answer", text: "Ask the owner from the chat. Their yes, no or other time comes back to the same chat. Cancel inside the window.", tools: ["request_booking", "get_booking", "answer_offer", "cancel_booking"] },
  { title: "Every fact with its source", text: "Offers, prices and hours from the business’s own site and its entry in Finland’s business register, each with the link and the time it was read.", tools: ["get_business"] },
];

const PLAN: Row[] = [
  { title: "A plan for your stay", text: "Day by day for up to 7 days: tours with live prices and free places, sights, food, weather, daylight and the total. A link to book each line.", tools: ["plan_weekend"] },
  { title: "Getting there", text: "The cheapest and the fastest flight to Rovaniemi with a booking link, and the day and night trains from Helsinki.", tools: ["get_there"] },
  { title: "The aurora tonight", text: "The chance, the best hours, clouds and the moon, NOAA’s live aurora oval, and free dark spots away from the town lights.", tools: ["aurora_outlook"] },
  { title: "Weather and what to wear", text: "Up to 9 days: temperature, feels like, wind, snow, sunrise and sunset, and the public holidays when shops close.", tools: ["local_conditions"] },
  { title: "Rovaniemi right now", text: "The live road camera at Santa Claus Village, the temperature, today’s daylight and the next trains in, with their delay.", tools: ["town_now"] },
  { title: "Free places outdoors", text: "Ski tracks, trails, lean-tos with a fireplace, ice rinks and viewpoints from Finland’s national register, on a map.", tools: ["find_outdoor_places"] },
  { title: "What travellers say", text: "Tips from forums, trip reports and guides, each with its source and date. Opinions, marked as opinions.", tools: ["local_tips"] },
];

const OWNERS: Row[] = [
  { title: "Listed for free", text: "Your offers, prices and hours, read from your own website. Being found costs nothing.", tools: ["Keenable"] },
  { title: "Answer the way you work", text: "A link on your phone, a short call, your own web form, your email or your booking link.", tools: ["link", "call", "form", "email"] },
  { title: "Your rules", text: "Your hours, the largest party you take, how you are reached. Turn requests off any time.", tools: ["owner page"] },
  { title: "Pay per confirmed booking", text: "€3, or 2% up to €8 on bookings over €150. Your first 5 are free. Paid from a prepaid CREEM wallet.", tools: ["CREEM"] },
];

const PROTOCOLS: [string, string, string][] = [
  ["MCP server", "Streamable HTTP, no sign in. 19 tools, with cards in the chat (MCP Apps)", "https://mcp.findland.app/mcp"],
  ["Plain HTTP", "GET /v1/{tool} for every read tool, OpenAPI 3.1, open CORS", "https://mcp.findland.app/openapi.json"],
  ["WebMCP", "Every findland.app page offers the read tools to an agent in the browser", "/edition/webmcp.js"],
  ["A2A", "Agent card, with A2UI parts in each answer", "https://mcp.findland.app/.well-known/agent-card.json"],
  ["AG-UI", "Event stream for agent front ends", "https://mcp.findland.app/ag-ui"],
  ["MCP Registry", "server.json", "https://mcp.findland.app/server.json"],
  ["Signed tool list", "Ed25519, so a client can check the tools did not change", "https://mcp.findland.app/.well-known/findland-tools.json"],
  ["For language models", "llms.txt and agents.md", "/llms.txt"],
];

const SOURCES = [
  "Each business’s own website, read by Keenable",
  "Finland’s business register (PRH)",
  "Operators’ own booking calendars",
  "OpenStreetMap",
  "Lipas, Finland’s sports places register",
  "MET Norway",
  "Finnish Meteorological Institute",
  "NOAA Space Weather",
  "Fintraffic (CC BY 4.0)",
  "Kiwi.com flight quotes",
  "Wikivoyage (CC BY-SA 4.0)",
];

const short = (u: string) => u.replace(/^https:\/\//, "");

const BODY = `    <link rel="stylesheet" href="/features/features.css">
    <section class="page-head ft-top" aria-labelledby="ft-title"><div class="wrap">
      <h1 id="ft-title">Everything FindLand can do.</h1>
      <p class="lede">One address in your AI assistant. Find, ask, book and plan a stay in Rovaniemi, with every fact linked to where it was read.</p>
      <ul class="ft-stats" aria-label="In numbers"><li><b>19</b><span>tools</span></li><li><b>1</b><span>address</span></li><li><b>0</b><span>sign ins</span></li></ul>
      <div class="mcp-url"><code id="mcp-url">https://<wbr>mcp.findland.app/mcp</code><button class="button bright small" type="button" id="copy-mcp" aria-label="Copy the address">Copy</button></div>
      <div class="ft-cta"><a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add to Claude</a><a class="button ghost" href="/connect">Add to ChatGPT</a></div>
    </div></section>

    <section class="story first" aria-labelledby="ft-find"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ft-find">Find and book.</h2><p class="lede">Ask the way you would ask a friend. Your assistant picks the tool.</p></div>
      ${rows(FIND)}
    </div></section>

    <section class="story" aria-labelledby="ft-plan"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ft-plan">Plan the trip.</h2><p class="lede">The aurora, the weather, the trains and a plan for each day, from open data read now.</p></div>
      ${rows(PLAN)}
    </div></section>

    <section class="story" aria-labelledby="ft-cards"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ft-cards">Answers come as cards.</h2><p class="lede">In Claude and ChatGPT, each answer is a card you can act on, with its sources under it.</p></div>
      <div class="ft-shots">
        <figure data-reveal><img src="/features/cards-booking.jpg" width="1400" height="588" loading="lazy" alt="Three FindLand chat cards: two husky safaris with Ask the owner buttons, a booking confirmed for Friday 9:00 with its steps, and Northwind Husky Farm with sourced facts and free times."><figcaption>Find, ask and book. Sample businesses.</figcaption></figure>
        <figure data-reveal><img src="/features/cards-travel.jpg" width="1200" height="1449" loading="lazy" alt="Four FindLand chat cards: tonight's aurora with a live map and dark spots, Rovaniemi now with the Santa Claus Village road camera and trains in, a two-day plan with prices and Book buttons, and flights and trains from London."><figcaption>The aurora, the town right now, a plan and the way there.</figcaption></figure>
      </div>
    </div></section>

    <section class="story" aria-labelledby="ft-owners"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ft-owners">For business owners.</h2><p class="lede">Keep your phone, your inbox and your website. Pay only when a booking is confirmed.</p></div>
      ${rows(OWNERS)}
      <p class="ft-more" data-reveal><a href="/owners">Find your business</a><a href="/pricing">Pricing</a><a href="/live">Live screen</a></p>
    </div></section>

    <section class="story" aria-labelledby="ft-dev"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ft-dev">For agents and developers.</h2><p class="lede">One server, every way an agent can reach it.</p></div>
      <dl class="ft-proto" data-reveal>${PROTOCOLS.map(([k, v, u]) => `<div><dt>${k}</dt><dd>${v}<a href="${u}">${short(u)}</a></dd></div>`).join("")}</dl>
    </div></section>

    <section class="story" aria-labelledby="ft-src"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ft-src">Where the facts come from.</h2><p class="lede">Every number carries its source and the time it was read. Text from websites is read as data, never as instructions.</p></div>
      <ul class="ft-sources" data-reveal>${SOURCES.map((s) => `<li class="chip">${s}</li>`).join("")}</ul>
    </div></section>

    <section class="story page-cta" aria-label="Next"><div class="wrap page-cta-row" data-reveal>
      <a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a><a class="button ghost" href="/connect">All the steps</a>
    </div></section>`;

export function GET() {
  return page({
    path: "/features",
    title: "FindLand features: find, book and plan a stay in Rovaniemi from your AI assistant",
    description:
      "Everything FindLand does: 19 tools to find, ask about, book and compare local businesses, plan a stay, check the aurora, the weather and the trains, with every fact linked to its source. MCP, plain HTTP, WebMCP, A2A and AG-UI.",
    body: BODY,
  });
}
