// findland.app/how-it-works: the four steps, every channel, and where FindLand starts.
import { ADD_TO_CLAUDE, CHANNELS, STEPS, page } from "@/edition-site/shell";

const BODY = `    <section class="page-head" aria-labelledby="how-title"><div class="wrap story-head">
      <h1 id="how-title">From a website to a booking.</h1>
      <p class="lede">Your assistant can read the whole web, but it cannot book a place that only answers the phone. FindLand finds how each business takes bookings and gets your request to the owner.</p>
    </div></section>
    <section class="story first" aria-label="Four steps"><div class="wrap">${STEPS}</div></section>
    <section id="channels" class="story" aria-labelledby="channels-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="channels-title">Every way a business already works.</h2><p class="lede">Owners keep their phone, their inbox and their website. FindLand reaches them the easiest way they have.</p></div>
      ${CHANNELS}
    </div></section>
    <section id="travel" class="story travel" aria-labelledby="travel-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="travel-title">Starting with travel in Lapland.</h2><p class="lede">Rovaniemi first: husky farms, reindeer farms, saunas and aurora guides, each read from its own website. Plumbers, electricians and car repair shops in town are listed too. Your assistant can also ask about the aurora tonight, the weather, trains and flights, and a plan for each day.</p></div>
      <ul class="asks">
        <li data-reveal>“A husky safari for two in Rovaniemi on Friday morning.”<small>Tours</small></li>
        <li data-reveal>“A private sauna evening for six in Rovaniemi.”<small>Wellness</small></li>
        <li data-reveal>“Someone to fix a leaking pipe in Rovaniemi tomorrow.”<small>Trades</small></li>
      </ul>
    </div></section>
    <section class="story page-cta" aria-label="Next"><div class="wrap page-cta-row" data-reveal>
      <a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a><a class="button ghost" href="/map">See every business on the live map</a>
    </div></section>`;

export function GET() {
  return page({
    path: "/how-it-works",
    title: "How FindLand works: from a business website to a confirmed booking",
    description:
      "Keenable reads each business's own website, your AI assistant asks through FindLand's MCP server, the owner answers by link, phone call or web form, and pays only for confirmed bookings.",
    body: BODY,
  });
}
