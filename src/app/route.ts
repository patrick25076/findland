// findland.app/: the short version. How it works, pricing and the live map have their own pages.
// The booking demo here uses sample businesses; the live service is the MCP address under Connect.
import { ADD_TO_CLAUDE, icon, page } from "@/edition-site/shell";

// Three logos, repeated so one set is always wider than the screen: the marquee never shows a gap.
const LOGOS = (named: boolean) =>
  `<li class="logo-item"><img class="mark" src="/edition/logos/keenable.png" alt="" width="160" height="94"><b>Keenable</b></li>` +
  `<li class="logo-item"><img src="/edition/logos/creem.svg" alt="${named ? "CREEM" : ""}" width="111" height="24"></li>` +
  `<li class="logo-item"><img src="/edition/logos/boat.svg" alt="${named ? "boat" : ""}" width="86" height="24"></li>`;

const BODY = `    <section class="hero" aria-labelledby="headline">
      <div class="wrap launch-stage"><div class="launch-copy">
        <h1 id="headline" class="enter"><img src="/edition/assets/findland.svg" width="1000" height="224" alt="FindLand"><span class="sr-only">: book local businesses from any AI assistant</span></h1>
        <p class="launch-dek enter">Any business, bookable by AI.<br> Even the ones that only answer the phone.</p>
        <div class="try-row enter">
          <a class="button bright" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener" data-copy-mcp="claude">Try in Claude</a>
          <a class="button ghost" href="/connect" data-copy-mcp="chatgpt">Try in ChatGPT</a>
          <a class="button ghost" href="#connect" data-copy-mcp="agent">Try in your agent</a>
        </div>
      </div>
      <div class="optics" data-finish="ice"><div class="optic-art"><img id="lens-art" src="/edition/assets/ice-lens.webp" alt="" width="1350" height="1350" fetchpriority="high"></div></div>
      </div>
      <button class="sky-control" data-motion-control type="button" aria-label="Pause motion"><span class="motion-icon" aria-hidden="true"></span><span class="motion-word">Pause motion</span></button>
    </section>

    <section class="logo-strip" aria-label="Built with Keenable, CREEM and boat">
      <div class="logo-track">
        <ul class="logo-set" role="list">${LOGOS(true).repeat(1)}${LOGOS(false).repeat(3)}</ul>
        <ul class="logo-set" aria-hidden="true">${LOGOS(false).repeat(4)}</ul>
      </div>
    </section>


    <link rel="stylesheet" href="/edition/arc.css">
    <section class="arc-s" aria-labelledby="arc-title" data-arc tabindex="-1">
      <div class="arc-pane">
        <div class="wrap arc-head"><h2 id="arc-title">Rovaniemi,<br> from your chat.</h2><div class="arc-side"><p class="arc-hint"><span class="arc-fine">Drag, or scroll sideways.</span><span class="arc-coarse">Swipe to browse.</span></p><div class="arc-nav"><button class="arc-prev" type="button" aria-label="Previous">←</button><button class="arc-next" type="button" aria-label="Next">→</button></div></div></div>
        <canvas aria-hidden="true"></canvas>
        <div class="arc-cursor" data-cursor aria-hidden="true"><span>Open</span></div>
        <ul class="arc-list"><li><a href="/rovaniemi/husky-safaris"><img src="/edition/photos/husky.webp" width="1200" height="900" loading="lazy" decoding="async" alt="A husky team pulling a sled with two people through snowy forest in Finnish Lapland"><b>Husky safari</b><span>“A husky safari for two on Friday morning.”</span></a></li><li><a href="/aurora"><img src="/edition/photos/aurora.webp" width="1200" height="800" loading="lazy" decoding="async" alt="Green northern lights swirling over a snowy hill with pines in Inari, Finnish Lapland"><b>The aurora tonight</b><span>“Will we see the northern lights tonight?”</span></a></li><li><div><img src="/edition/photos/reindeer.webp" width="1200" height="675" loading="lazy" decoding="async" alt="Two people in a sleigh pulled by a reindeer across a snowy field in Lapland"><b>Reindeer</b><span>“A reindeer sleigh ride for the kids on Sunday.”</span></div></li><li><div><img src="/edition/photos/snowmobile.webp" width="1200" height="900" loading="lazy" decoding="async" alt="A snowmobile with its light on, under snow-loaded trees at night"><b>Snowmobile</b><span>“Compare snowmobile tours for Saturday.”</span></div></li><li><div><img src="/edition/photos/sauna.webp" width="1200" height="816" loading="lazy" decoding="async" alt="A wooden smoke sauna by a snowy forest in winter"><b>Sauna</b><span>“A private sauna evening for six.”</span></div></li><li><div><img src="/edition/photos/firehut.webp" width="1200" height="900" loading="lazy" decoding="async" alt="A wooden fire hut in the snow under green and red northern lights"><b>Fire huts and lean-tos</b><span>“Where can we make a fire in the forest?”</span></div></li><li><a href="/features"><img src="/edition/photos/outdoors.webp" width="1200" height="801" loading="lazy" decoding="async" alt="Northern lights over frozen shrubs and snow in Lapland"><b>Your weekend</b><span>“Plan our weekend in Rovaniemi.”</span></a></li></ul>
        <div class="wrap arc-foot"><p class="arc-credits">Photos on Wikimedia Commons: <a href="https://commons.wikimedia.org/wiki/File:Dog_Sled_Saarisleka_2.jpg">KotaiB</a> (CC BY-SA 4.0), <a href="https://commons.wikimedia.org/wiki/File:Northern_lights_band_swirls_above_Vuopajanniemi,_Inari,_Lapland,_Finland,_2018_March.jpg">Ximonic (Simo Räsänen)</a> (CC BY-SA 4.0), <a href="https://commons.wikimedia.org/wiki/File:Reindeer_Sleigh_Ride-Lapland.jpg">Yair Haklai</a> (CC BY-SA 4.0), <a href="https://commons.wikimedia.org/wiki/File:Snowmobile_(5316247458).jpg">Timo Newton-Syms</a> (CC BY-SA 2.0), <a href="https://commons.wikimedia.org/wiki/File:Public_Smoke_Sauna_at_Kuusij%C3%A4rvi,_Vantaa,_Finland,_January_2021.jpg">Ximonic (Simo Räsänen)</a> (CC BY 3.0), <a href="https://commons.wikimedia.org/wiki/File:Aurora_borealis_over_grillkota,_Naamijoki,_Pello.jpg">YosemiteYamper</a> (CC BY-SA 4.0), <a href="https://commons.wikimedia.org/wiki/File:Aurora_borealis_over_Lapland_(Unsplash).jpg">Vincent Guth</a> (CC0).</p></div>
      </div>
      <script type="application/json">[{"image": "/edition/photos/husky.webp", "title": "Husky safari", "caption": "“A husky safari for two on Friday morning.”", "href": "/rovaniemi/husky-safaris"}, {"image": "/edition/photos/aurora.webp", "title": "The aurora tonight", "caption": "“Will we see the northern lights tonight?”", "href": "/aurora"}, {"image": "/edition/photos/reindeer.webp", "title": "Reindeer", "caption": "“A reindeer sleigh ride for the kids on Sunday.”"}, {"image": "/edition/photos/snowmobile.webp", "title": "Snowmobile", "caption": "“Compare snowmobile tours for Saturday.”"}, {"image": "/edition/photos/sauna.webp", "title": "Sauna", "caption": "“A private sauna evening for six.”"}, {"image": "/edition/photos/firehut.webp", "title": "Fire huts and lean-tos", "caption": "“Where can we make a fire in the forest?”"}, {"image": "/edition/photos/outdoors.webp", "title": "Your weekend", "caption": "“Plan our weekend in Rovaniemi.”", "href": "/features"}]</script>
    </section>

    <section class="relay" aria-labelledby="relay-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="relay-title">One request, the way each business works.</h2><p class="lede">FindLand takes the request from any assistant and gets it to the owner by the channel they already use. The answer comes back to the chat.</p></div>
      <div class="relay-flow" aria-hidden="true">
        <div class="relay-node">${icon("chat")}<b>Your assistant</b><span>Claude, ChatGPT, any MCP client</span></div>
        <div class="relay-wire"><i></i></div>
        <div class="relay-node relay-core"><span class="relay-mark"><img src="/edition/assets/findland.svg" alt="FindLand" width="118" height="27"></span><span>Finds who fits, checks the owner’s rules</span></div>
        <div class="relay-wire"><i></i></div>
        <ul class="relay-ways">
          <li class="w-call">${icon("phone")}<b>Phone call</b><span>A voice agent asks one question</span></li>
          <li class="w-form">${icon("form")}<b>Web form</b><span>Filled in on their own site</span></li>
          <li class="w-email">${icon("chat")}<b>Email</b><span>Answered with one tap</span></li>
          <li class="w-link">${icon("link")}<b>Booking link</b><span>Their own online system</span></li>
        </ul>
        <div class="relay-wire"><i></i></div>
        <div class="relay-node relay-yes">${icon("answer")}<b>The owner says yes</b><span>Back in your chat, with a receipt</span></div>
      </div>
      <p class="sr-only">A request goes from your assistant to FindLand, then to the owner by phone call, web form, email or their booking link, and the answer comes back to your chat.</p>
    </div></section>

    <section id="in-chat" class="chat-spread" aria-labelledby="chat-title"><div class="wrap chat-grid">
      <div class="chat-copy" data-reveal>
        <h2 id="chat-title">Booked in a chat.</h2>
        <p class="lede">Ask your assistant the way you would ask a friend. FindLand finds the places that fit, sends your request to the owner and brings the answer back.</p>
        <ol class="chat-steps">
          <li class="on"><span>9:02</span>You ask, in plain words.</li>
          <li><span>9:02</span>FindLand finds who fits.</li>
          <li><span>9:04</span>The owner says yes from their phone.</li>
        </ol>
        <a class="button ghost" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">Add FindLand to Claude</a>
      </div>
      <div class="phone" role="img" aria-label="A sample chat on a phone. Someone asks for a husky safari for two in Rovaniemi on Friday morning. FindLand finds Northwind Husky Farm, the person asks the owner, and the owner confirms Friday at 9:00 for 2 people.">
        <div class="phone-btn b1"></div><div class="phone-btn b2"></div><div class="phone-btn b3"></div><div class="phone-btn b4"></div>
        <div class="phone-screen" id="phone-chat" aria-hidden="true">
          <div class="pc-island"></div>
          <div class="pc-status"><b>9:41</b><span class="pc-icons"><svg viewBox="0 0 18 12" width="18" height="12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 16 12" width="16" height="12"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0z"/><path d="M3.4 6.8a6.5 6.5 0 0 1 9.2 0l-1.3 1.3a4.7 4.7 0 0 0-6.6 0z"/><path d="M1.1 4.5a9.8 9.8 0 0 1 13.8 0l-1.3 1.3a8 8 0 0 0-11.2 0z"/></svg><i class="pc-battery"><i></i></i></span></div>
          <div class="pc-top"><span class="pc-menu"></span><b>Assistant</b><span class="pc-new"></span></div>
          <div class="pc-body"></div>
          <div class="pc-compose"><span class="pc-plus">+</span><span class="pc-input"><span class="pc-text"></span><span class="pc-hint">Ask anything</span></span><span class="pc-send"></span></div>
          <div class="pc-home"></div>
        </div>
      </div>
    </div></section>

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
        <div id="card-slot"><p class="plain-answer">Northwind Husky Farm offers a two-hour safari. Aurora Sleds takes bookings by phone.</p></div>
        <div id="host-actions"></div>
        <div id="confirmation" class="guest-confirm" hidden><h3>Send this request?</h3><p id="request-summary"></p><div><button id="send-request" class="button bright" type="button">Send demo request</button><button id="change-time" class="quiet-action" type="button">Change time</button></div></div>
        <p id="flow-announcement" class="sr-only" aria-live="polite"></p>
        <noscript><p>The interactive cards need JavaScript. This example uses fictional businesses and makes no live requests.</p></noscript>
      </div>
    </div></section>

    <section id="owners" class="business-note" aria-labelledby="owner-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="owner-title">Your phone is<br> the booking desk.</h2><p>Accept a visit, offer a different time, or turn it down. The answer goes straight back to the guest’s chat.</p>
        <div class="owner-actions"><a class="button bright" href="/owners">Claim your business</a><button id="owner-example" class="button ghost" type="button">Try an owner’s counteroffer</button></div></div>
      <ul class="benefits">
        <li data-reveal>${icon("chat")}<p><b>New guests from AI assistants.</b> People who ask Claude or ChatGPT for a safari can now book yours.</p></li>
        <li data-reveal>${icon("phone")}<p><b>No new software.</b> Keep your phone, your inbox and your own website. Nothing to install.</p></li>
        <li data-reveal>${icon("paid")}<p><b>Pay only for bookings.</b> €3 per confirmed booking, up to €8 on big ones. Your first 5 are free.</p></li>
        <li data-reveal>${icon("answer")}<p><b>Your rules.</b> Largest group, days and hours. Requests outside them never reach you.</p></li>
        <li data-reveal>${icon("link")}<p><b>Answer your way.</b> A link on your phone, a short call, or your own web form.</p></li>
        <li data-reveal>${icon("watch")}<p><b>Always up to date.</b> Change your website and the listing follows, every fact with its source.</p></li>
      </ul>
    </div></section>

    <section id="connect" class="business-note connect-note" aria-labelledby="connect-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="connect-title">Book for real<br> from your chat.</h2><p>Add FindLand to Claude or ChatGPT. It finds real businesses, reads their own websites and sends your request to the owner. Ask it about the aurora tonight, the weather, trains and flights, or a plan for your stay.</p></div>
      <ol class="connect-steps" data-reveal>
        <li><span>Press <a class="button bright small" href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener" data-copy-mcp="claude">Add to Claude</a> Claude opens with FindLand filled in. Press Add.</span></li>
        <li><span>Anywhere else, paste this address where your assistant adds an MCP server.<span class="mcp-url"><code id="mcp-url">https://<wbr>mcp.findland.app/mcp</code><button class="quiet-action" type="button" id="copy-mcp" aria-label="Copy the MCP address">Copy</button></span></span></li>
        <li><span>In ChatGPT, or on a phone: <a href="/connect">follow the steps on the connect page</a>.</span></li>
        <li><span>Ask: “Find a husky safari for two in Rovaniemi on Friday.” Agents can read <a href="/agents.md">agents.md</a> and <a href="/llms.txt">llms.txt</a>.</span></li>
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
    scripts: ["/edition/phone.js", "/edition/edition-sky.js", "/edition/cards/fixtures.js", "/edition/edition-booking.js", "/edition/connect.js", "/edition/arc.js"],
  });
}
