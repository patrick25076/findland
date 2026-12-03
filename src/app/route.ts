// findland.app/: the short version. How it works, pricing and the live map have their own pages.
// The booking demo here uses sample businesses; the live service is the MCP address under Connect.
import { icon, page } from "@/edition-site/shell";

// Three logos, repeated so one set is always wider than the screen: the marquee never shows a gap.
const LOGOS = (named: boolean) =>
  `<li class="logo-item"><img class="mark" src="/edition/logos/keenable.png" alt="" width="160" height="94"><b>Keenable</b></li>` +
  `<li class="logo-item"><img src="/edition/logos/creem.svg" alt="${named ? "CREEM" : ""}" width="111" height="24"></li>` +
  `<li class="logo-item"><img src="/edition/logos/boat.svg" alt="${named ? "boat" : ""}" width="86" height="24"></li>`;

const BODY = `    <section class="hero" aria-labelledby="headline">
      <div class="sky-field" aria-hidden="true"><canvas id="pixel-night"></canvas></div>
      <div class="wrap launch-stage"><div class="launch-copy">
        <h1 id="headline" class="enter"><img src="/edition/assets/findland.svg" width="1000" height="224" alt="FindLand"><span class="sr-only">: book local businesses from any AI assistant</span></h1>
        <p class="launch-dek enter">Any business, bookable by AI.<br> Even the ones that only answer the phone.</p>
        <form id="find-form" class="find-box enter" action="/find" role="search">
          <label class="sr-only" for="find-q">What do you need?</label>
          <textarea id="find-q" name="q" rows="1" maxlength="160" placeholder="A husky safari for two in Rovaniemi on Friday"></textarea>
          <button class="button bright" type="submit">Find</button>
        </form>
        <div class="launch-actions enter"><a class="quiet-action" href="#demo-frame">Try a sample booking</a><a class="quiet-action" href="/owners">Your business? Claim it</a></div>
        <p class="hero-facts enter">Works in Claude and ChatGPT today. Free to list. €3 per confirmed booking.</p>
      </div>
      <div class="optics" data-finish="ice"><div class="optic-art"><img id="lens-art" src="/edition/assets/ice-lens.webp" alt="" width="1350" height="1350" fetchpriority="high"></div></div>
      </div>
      <button class="sky-control" data-motion-control type="button" aria-label="Pause motion"><span class="motion-icon" aria-hidden="true"></span><span class="motion-word">Pause motion</span></button>
    </section>

    <section id="find-results" class="find-results" aria-live="polite" hidden><div class="wrap"><p id="find-status" class="find-status"></p></div></section>

    <section class="logo-strip" aria-label="Built with Keenable, CREEM and boat">
      <div class="logo-track">
        <ul class="logo-set" role="list">${LOGOS(true).repeat(1)}${LOGOS(false).repeat(3)}</ul>
        <ul class="logo-set" aria-hidden="true">${LOGOS(false).repeat(4)}</ul>
      </div>
    </section>

    <section id="businesses" class="businesses" aria-labelledby="ring-title" hidden><div class="wrap">
      <div class="story-head"><h2 id="ring-title">Already on FindLand.</h2><p class="lede" id="ring-count">Every business in Rovaniemi, each read from its own website.</p></div></div>
      <div class="ring-stage" id="ring-stage" aria-hidden="true"><div class="ring"></div></div>
      <div class="wrap page-cta-row ring-actions"><a class="quiet-action" href="/map">See them all on the live map</a><a class="quiet-action" href="/owners">Find yours and claim it</a></div>
    </section>

    <section id="product" class="booking-spread" aria-labelledby="booking-title"><div class="wrap spread-grid">
      <div class="booking-intro">
        <h2 id="booking-title">Try a booking.</h2>
        <fieldset class="story-picks"><legend class="sr-only">Sample booking</legend>
          <label><input type="radio" name="story" value="safari" checked><span>Husky safari</span></label>
          <label><input type="radio" name="story" value="repair"><span>Pipe repair</span></label>
        </fieldset>
        <blockquote id="request-quote">“Can you find a husky safari for two in Rovaniemi on Friday morning?”</blockquote>
        <p class="fixture-note">Sample businesses with scripted owner replies. To book real ones, <a href="#connect">connect FindLand</a>.</p>
      </div>
      <div class="card-host" id="demo-frame" tabindex="-1">
        <div class="flow-nav"><ol aria-label="Booking progress"><li aria-current="step">Find</li><li>Choose</li><li>Book</li></ol><button id="restart" class="quiet-action" type="button" hidden>Start over</button></div>
        <div id="card-slot"><p class="plain-answer">Northwind Husky Farm offers a two-hour safari. Aurora Sleds has an information-only listing.</p></div>
        <div id="host-actions"></div>
        <div id="confirmation" class="guest-confirm" hidden><h3>Send this request?</h3><p id="request-summary"></p><div><button id="send-request" class="button bright" type="button">Send demo request</button><button id="change-time" class="quiet-action" type="button">Change time</button></div></div>
        <p id="flow-announcement" class="sr-only" aria-live="polite"></p>
        <noscript><p>The interactive cards need JavaScript. This example uses fictional businesses and makes no live requests.</p></noscript>
      </div>
    </div></section>

    <section id="owners" class="business-note" aria-labelledby="owner-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="owner-title">Your phone is<br> the booking desk.</h2><p>Accept a visit, offer a different time, or turn it down. The answer goes straight back to the guest’s chat.</p>
        <div class="owner-actions"><a class="button bright" href="/owners">Claim your business</a><button id="owner-example" class="quiet-action" type="button">Try an owner’s counteroffer</button></div></div>
      <ul class="owner-lines" data-reveal>
        <li><p><b>New guests from AI assistants.</b> People who ask Claude for a safari can now book yours.</p></li>
        <li><p><b>No new software.</b> Keep your phone, your inbox and your own website.</p></li>
        <li><p><b>Pay only for bookings.</b> €3 per confirmed booking. Your first 5 bookings are free.</p></li>
      </ul>
    </div></section>

    <section class="next-pages" aria-label="More about FindLand"><div class="wrap">
      <ul class="page-links">
        <li data-reveal><a href="/how-it-works">${icon("find")}<span><b>How it works</b>From a business’s own website to a confirmed booking.</span>${icon("arrow")}</a></li>
        <li data-reveal><a href="/pricing">${icon("paid")}<span><b>Pricing</b>€3 per confirmed booking. Nothing else.</span>${icon("arrow")}</a></li>
        <li data-reveal><a href="/map">${icon("map")}<span><b>Live map</b>Every business in Rovaniemi, and which ones take bookings.</span>${icon("arrow")}</a></li>
      </ul>
    </div></section>

    <section id="connect" class="business-note connect-note" aria-labelledby="connect-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="connect-title">Book for real<br> from your chat.</h2><p>Add FindLand to Claude. It finds real businesses, reads their own websites and sends your request to the owner.</p></div>
      <ol class="connect-steps" data-reveal>
        <li><span>In Claude, open Settings, then Connectors, then Add custom connector.</span></li>
        <li><span>Paste this address.<span class="mcp-url"><code id="mcp-url">https://<wbr>mcp.findland.app/mcp</code><button class="quiet-action" type="button" id="copy-mcp" aria-label="Copy the MCP address">Copy</button></span></span></li>
        <li><span>Ask: “Find a husky safari for two in Rovaniemi on Friday.”</span></li>
        <li><span>In ChatGPT or another assistant, add the same address wherever it accepts an MCP server. Agents can read <a href="/llms.txt">llms.txt</a>.</span></li>
      </ol>
    </div></section>
  <dialog id="source-dialog" aria-labelledby="source-title"><div class="source-heading"><h2 id="source-title">Listing source</h2><button class="quiet-action" type="button" id="close-source">Close</button></div><p id="source-address"></p><ul id="source-facts"></ul><p class="fixture-note">From the sample business record.</p></dialog>`;

export function GET() {
  return page({
    path: "/",
    title: "FindLand: any business, bookable by AI",
    description:
      "FindLand lets Claude, ChatGPT and other AI assistants book local businesses that only take bookings by phone. Owners answer from their phone and pay only for confirmed bookings.",
    body: BODY,
    scripts: ["/edition/find.js", "/edition/ring.js", "/edition/edition-sky.js", "/edition/cards/fixtures.js", "/edition/edition-booking.js", "/edition/connect.js"],
  });
}
