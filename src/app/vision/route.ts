import { TOOLS_ALL, TOWNS } from "@/site/figures";
// findland.app/vision: why FindLand exists and where it goes. What runs today is marked Today; the rest is marked Next
// and said plainly as not built yet. Page styles and the compass needle live in public/vision/.
import { ADD_TO_CLAUDE, icon, page } from "@/edition-site/shell";

// The compass: four directions the same idea travels in. `now` says whether the status line runs today.
const DIRS: { k: string; deg: number; name: string; line: string; now: boolean; status: string }[] = [
  { k: "n", deg: 0, name: "Physical", line: "Places you walk into: a husky farm, a sauna, a table, a room for the night.", now: true, status: "Tours, saunas and stays across Lapland." },
  { k: "e", deg: 90, name: "Common", line: "The everyday ones too: the plumber, the dentist, the garage. Anyone who answers the phone.", now: false, status: "Trades, clinics and repairs, the same way." },
  { k: "s", deg: 180, name: "Correct", line: "It acts only on what it can show: each fact with its source and the time it was read.", now: true, status: "Owner rules checked first, a receipt for every change." },
  { k: "w", deg: 270, name: "Portable", line: "Any town, any trade, any assistant. Nothing new for the owner to install.", now: true, status: "One address over MCP, OpenAPI, A2A, WebMCP and AG-UI." },
];

const tick = (i: number) => {
  const a = (i * 5 * Math.PI) / 180;
  const len = i % 18 === 0 ? 18 : i % 3 === 0 ? 10 : 5;
  const r1 = 184 - len;
  const p = (r: number) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
  return `<path class="${i % 18 === 0 ? "c" : i % 3 === 0 ? "m" : ""}" d="M${p(r1)} L${p(184)}"/>`;
};

const ROSE = `<svg class="vz-rose" viewBox="-200 -200 400 400" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="vz-n" x1="0" y1="-120" x2="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e9fff5"/><stop offset="1" stop-color="#7fe0b5"/></linearGradient>
            <linearGradient id="vz-s" x1="0" y1="120" x2="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3b4a66"/><stop offset="1" stop-color="#8fa9d8"/></linearGradient>
            <radialGradient id="vz-glow"><stop offset="0" stop-color="#bdefd9" stop-opacity=".22"/><stop offset="1" stop-color="#bdefd9" stop-opacity="0"/></radialGradient>
          </defs>
          <circle r="150" fill="url(#vz-glow)"/>
          <circle class="vz-ring" r="190"/>
          <g class="vz-ticks">${Array.from({ length: 72 }, (_, i) => tick(i)).join("")}</g>
          <circle class="vz-ring dash" r="128"/>
          <circle class="vz-ring" r="62"/>
          <g class="vz-needle">
            <path d="M0 -122 L15 0 L0 0Z" fill="url(#vz-n)"/><path d="M0 -122 L-15 0 L0 0Z" fill="#bdefd9" opacity=".72"/>
            <path d="M0 122 L15 0 L0 0Z" fill="url(#vz-s)" opacity=".8"/><path d="M0 122 L-15 0 L0 0Z" fill="#2a3550"/>
            <circle r="8" fill="#0b0f14" stroke="#e9fff5" stroke-width="2"/>
          </g>
        </svg>`;

const STEPS: [string, string, string][] = [
  ["Know", "Every business, read from its own site.", "Offers, prices, hours and how it takes bookings, each fact with its source."],
  ["Reach", "One address, any assistant.", "Claude, ChatGPT or an agent of its own. No sign in, no new app."],
  ["Act", "The request reaches a person.", "By the way the owner already works. The answer comes back to the chat."],
];

const ROAD: [boolean, string, string][] = [
  [true, "Rovaniemi, live.", "Tours, saunas and stays, the aurora, trains and flights, in any assistant."],
  [true, "Lapland’s towns, live.", "Levi, Ylläs, Saariselkä, Inari, Kemi and 14 more, read the same way."],
  [false, "Every town in Finland.", "Any place on the map, then beyond."],
  [false, "Everyday trades.", "Plumbers, clinics and garages: anyone who answers the phone."],
  [false, "Replies in plain words.", "An owner’s text like “closed on Mondays now” updates the listing."],
  [false, "Demand owners can see.", "What guests asked for that nobody could take."],
];

const TRUST: [string, string, string][] = [
  ["find", "Facts with sources.", "Every line links to its page, with the time it was read."],
  ["answer", "Owner rules first.", "Group size, days and hours are checked before a request goes out."],
  ["link", "Signed receipts.", "Every change to a booking gets a receipt anyone can check."],
  ["paid", "Paid on outcome.", "€3 per confirmed booking, up to €8 on big ones. The owner sees the fee first."],
  ["watch", "Places are never sold.", "Results are ordered by fit. No business pays to rank higher."],
  ["chat", "The person decides.", "Nothing is sent or cancelled without a yes in the chat."],
];

const BODY = `    <link rel="stylesheet" href="/vision/vision.css">
    <section class="page-head vz-hero" aria-labelledby="vision-title"><div class="wrap vz-hero-in">
      <h1 id="vision-title" class="enter">How assistants get things done in the physical economy.</h1>
      <div class="vz-hero-row">
        <p class="lede enter">Assistants can read the whole web. Most businesses still run on a phone and an inbox. FindLand lets any assistant get things done with them.</p>
        <div class="vz-cta enter"><a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a><a class="button ghost" href="/features">See it running</a></div>
      </div>
      <ul class="vz-proof enter" aria-label="What runs today">
        <li><b>${TOWNS}</b><span>Lapland towns live today</span></li>
        <li><b>${TOOLS_ALL}</b><span>Tools in any assistant</span></li>
        <li><b>4</b><span>Ways to reach an owner</span></li>
        <li><b>€3</b><span>Per confirmed booking</span></li>
      </ul>
    </div></section>

    <section class="story vz-compass-s" aria-labelledby="vz-dirs"><div class="wrap">
      <div class="vz-compass" data-compass>
        <div class="vz-chead"><h2 id="vz-dirs">One idea, four directions.</h2><p class="lede">Any business, bookable by AI. Point it at anything people book.</p></div>
        ${DIRS.map(
          (d) =>
            `<article class="vz-dir ${d.k}" data-deg="${d.deg}"><h3><span aria-hidden="true">${d.k.toUpperCase()}</span>${d.name}</h3><p>${d.line}</p><p class="vz-status"><span class="chip${d.now ? " on" : ""}">${d.now ? "Today" : "Next"}</span>${d.status}</p></article>`,
        ).join("\n        ")}
        <div class="vz-rose-wrap">${ROSE}</div>
      </div>
    </div></section>

    <section class="story vz-steps-s" aria-labelledby="vz-how"><div class="wrap">
      <div class="vz-head"><h2 id="vz-how">Three steps, any business.</h2><p class="lede">The same three steps for a husky safari today and a plumber next.</p></div>
      <ol class="vz-steps">${STEPS.map(
        ([k, b, p], i) => `<li><span class="vz-n">0${i + 1}</span><p class="vz-k">${k}</p><h3>${b}</h3><p>${p}</p>${i === 2 ? `<p class="vz-ways"><span class="chip">Phone call</span><span class="chip">Web form</span><span class="chip">Email</span><span class="chip">Booking link</span></p>` : ""}</li>`,
      ).join("")}</ol>
    </div></section>

    <section class="story vz-road-s" aria-labelledby="road-title"><div class="wrap">
      <div class="vz-head"><h2 id="road-title">Where it goes.</h2><p class="lede">Rovaniemi first, because its winter is short, busy and booked by phone. Now Lapland. Then every town.</p></div>
      <ol class="vz-road">${ROAD.map(([now, b, p]) => `<li${now ? ' class="now"' : ""}><span class="chip${now ? " on" : ""}">${now ? "Today" : "Next"}</span><h3>${b}</h3><p>${p}</p></li>`).join("")}</ol>
    </div></section>

    <section class="story vz-trust-s" aria-labelledby="trust-title"><div class="wrap">
      <div class="vz-head"><h2 id="trust-title">Built to be trusted.</h2><p class="lede">An assistant acting for a person has to be right about the facts and careful with the money.</p></div>
      <ul class="vz-trust">${TRUST.map(([i, b, p]) => `<li>${icon(i)}<h3>${b}</h3><p>${p}</p></li>`).join("")}</ul>
    </div></section>

    <section class="story vz-close" aria-labelledby="vz-close"><div class="wrap">
      <h2 id="vz-close">Any business, bookable by AI.</h2>
      <div class="page-cta-row"><a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a><a class="button ghost" href="/map">See the live map</a><a class="button ghost" href="/owners">Claim your business</a></div>
    </div></section>`;

export function GET() {
  return page({
    path: "/vision",
    title: "FindLand vision: how assistants get things done in the physical economy",
    description:
      "Assistants can read the web but cannot book a business that runs on a phone and an inbox. FindLand reads each business from its own site, gives any assistant one address, and gets the request to the owner. Live in Rovaniemi, then every town and every trade.",
    body: BODY,
    scripts: ["/vision/vision.js"],
  });
}
