// findland.app/vision: why FindLand exists and where it goes. "Next" items are said plainly as not built yet.
import { ADD_TO_CLAUDE, CHANNELS, icon, page } from "@/edition-site/shell";

const BODY = `    <section class="page-head" aria-labelledby="vision-title"><div class="wrap story-head">
      <h1 id="vision-title">The execution layer for the physical economy.</h1>
      <p class="lede">Assistants can read the whole web. They still cannot book a husky safari, a sauna evening or a plumber, because most small businesses run on a phone and an inbox. FindLand is how an assistant gets something done with any of them.</p>
    </div></section>

    <section class="story first" aria-labelledby="parts-title"><div class="wrap">
      <h2 id="parts-title" class="sr-only">Three parts</h2>
      <ol class="how-steps vision-parts">
        <li data-reveal>${icon("find")}<span class="step-n">Know</span><p><b>Every business, read from its own site.</b> Keenable reads what each place offers, its prices, hours and how it takes bookings today. Every fact keeps its source, and the listing follows when the page changes.</p></li>
        <li data-reveal>${icon("chat")}<span class="step-n">Reach</span><p><b>One address any assistant can use.</b> An MCP server for Claude, ChatGPT and any assistant that speaks MCP, an agent card for other agents, and llms.txt for the rest.</p></li>
        <li data-reveal>${icon("answer")}<span class="step-n">Act</span><p><b>The request reaches a person.</b> By a link on the owner’s phone, a short call or their own web form. The answer comes back to the chat, and the business pays only when it works.</p></li>
      </ol>
    </div></section>

    <section class="story" aria-labelledby="ch-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="ch-title">Through every channel a business already has.</h2><p class="lede">No new app for the owner. FindLand picks the easiest way in that each business already uses.</p></div>
      ${CHANNELS}
    </div></section>

    <section class="story travel" aria-labelledby="road-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="road-title">Where it goes.</h2><p class="lede">Rovaniemi first, because its winter is short, busy and booked by phone. Then every town.</p></div>
      <ul class="roadmap">
        <li data-reveal><span class="road-when now">Today</span><p><b>Rovaniemi, live.</b> Every business in town read from its own website, on a live map. Bookings by link, call or web form, paid through CREEM. Plus the aurora, the weather, trains and flights, and a plan for each day.</p></li>
        <li data-reveal><span class="road-when">Next</span><p><b>Every town in Finland.</b> The same reading for any town on the map, starting with Lapland’s ski resorts.</p></li>
        <li data-reveal><span class="road-when">Next</span><p><b>Replies in plain words.</b> Owners answer by WhatsApp or text, and a reply like “closed on Mondays now” updates the listing.</p></li>
        <li data-reveal><span class="road-when">Next</span><p><b>Demand an owner can see.</b> What guests asked for that nobody could take, so a business knows what to offer.</p></li>
      </ul>
    </div></section>

    <section class="story" aria-labelledby="trust-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="trust-title">Built to be trusted.</h2><p class="lede">An assistant acting for a person has to be right about the facts and careful with the money.</p></div>
      <ul class="benefits wide-benefits">
        <li data-reveal>${icon("find")}<p><b>Facts with sources.</b> Every line on a listing links to the page it came from, with the time it was read.</p></li>
        <li data-reveal>${icon("answer")}<p><b>Owner rules first.</b> Group size, days and hours are checked before a request is sent.</p></li>
        <li data-reveal>${icon("link")}<p><b>Signed receipts.</b> Every change to a booking gets a receipt anyone can check.</p></li>
        <li data-reveal>${icon("paid")}<p><b>Paid on outcome.</b> €3 per confirmed booking, up to €8 on big ones, charged after the cancellation window. The owner sees the exact fee first.</p></li>
        <li data-reveal>${icon("watch")}<p><b>Places are never sold.</b> Results are ordered by fit. No business pays to rank higher.</p></li>
        <li data-reveal>${icon("chat")}<p><b>The person decides.</b> A request goes out only when you ask for one, and the assistant asks before it cancels.</p></li>
      </ul>
    </div></section>

    <section class="story page-cta" aria-label="Next"><div class="wrap page-cta-row" data-reveal>
      <a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a><a class="button ghost" href="/map">See the live map</a><a class="button ghost" href="/owners">Claim your business</a>
    </div></section>`;

export function GET() {
  return page({
    path: "/vision",
    title: "FindLand vision: the execution layer for the physical economy",
    description:
      "Assistants can read the web but cannot book a business that runs on a phone and an inbox. FindLand reads every business from its own site, gives any assistant one address, and gets the request to the owner through every channel.",
    body: BODY,
  });
}
