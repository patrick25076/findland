// The landing page at findland.app/. Static HTML; its styles, scripts, logos and card files live in public/edition.
// The booking demo on it uses sample businesses; the live service is the MCP address in the Connect section.

const HTML = `<!doctype html>
<html lang="en" data-type="software">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>FindLand: any business, bookable by AI</title>
  <meta name="description" content="FindLand lets Claude and other AI assistants book local businesses that only take bookings by phone. Owners answer from their phone and pay only for confirmed bookings.">
  <link rel="canonical" href="https://findland.app/">
  <meta name="theme-color" content="#080a09"><meta name="color-scheme" content="dark">
  <meta property="og:type" content="website"><meta property="og:site_name" content="FindLand"><meta property="og:url" content="https://findland.app/">
  <meta property="og:title" content="FindLand: any business, bookable by AI">
  <meta property="og:description" content="Book local businesses from your AI assistant. Even the ones that only answer the phone.">
  <meta property="og:image" content="https://findland.app/edition/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="The FindLand wordmark over a pixel night sky with three glass lenses">
  <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="FindLand: any business, bookable by AI">
  <meta name="twitter:description" content="Book local businesses from your AI assistant. Even the ones that only answer the phone."><meta name="twitter:image" content="https://findland.app/edition/og.jpg">
  <link rel="icon" href="/edition/assets/idot.svg" type="image/svg+xml">
  <link rel="alternate" type="text/plain" href="/llms.txt" title="FindLand for language models">
  <link rel="preload" href="/edition/assets/bricolage.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/edition/styles.css"><link rel="stylesheet" href="/edition/edition.css"><link rel="stylesheet" href="/edition/story.css">
  <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","@id":"https://findland.app/#org","name":"FindLand","url":"https://findland.app/","logo":"https://findland.app/edition/assets/findland.svg"},{"@type":"WebSite","name":"FindLand","url":"https://findland.app/","publisher":{"@id":"https://findland.app/#org"}},{"@type":"SoftwareApplication","name":"FindLand","url":"https://findland.app/","applicationCategory":"BusinessApplication","operatingSystem":"Web","description":"An MCP server that lets AI assistants find and book local businesses that only take bookings by phone. Owners answer from their phone and pay a fixed fee per confirmed booking.","offers":{"@type":"Offer","price":"0","priceCurrency":"EUR","description":"Free listing. Each confirmed booking costs 1 to 6 euro, set by what a booking is worth."}}]}</script>
  <script defer src="/edition/main.js"></script><script defer src="/edition/edition-sky.js"></script><script defer src="/edition/cards/fixtures.js"></script><script defer src="/edition/edition-booking.js"></script><script defer src="/edition/connect.js"></script><script defer src="/edition/story.js"></script>
</head>
<body class="edition">
  <a class="skip" href="#main">Skip to content</a>
  <header class="masthead">
    <div class="wrap nav-row">
      <a class="brand-home" href="/" aria-label="FindLand home"><img class="nav-logo" src="/edition/assets/findland.svg" alt="FindLand" width="118" height="27"></a>
      <nav aria-label="Main navigation"><a href="#how">How it works</a><a href="#owners">For owners</a><a href="#pricing">Pricing</a></nav>
      <a class="nav-cta" href="#connect">Add to Claude</a><button class="menu-button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><span></span><span></span></button>
    </div>
    <nav id="mobile-menu" class="mobile-menu" aria-label="Mobile navigation" hidden><a href="#how">How it works</a><a href="#product">Booking</a><a href="#owners">For owners</a><a href="#pricing">Pricing</a><a href="#connect">Connect</a></nav>
  </header>
  <main id="main">
    <section class="hero" aria-labelledby="headline">
      <div class="sky-field" aria-hidden="true"><canvas id="pixel-night"></canvas></div>
      <div class="wrap launch-stage"><div class="launch-copy">
        <h1 id="headline" class="enter"><img src="/edition/assets/findland.svg" width="1000" height="224" alt="FindLand"><span class="sr-only">: book local businesses from any AI assistant</span></h1>
        <p class="launch-dek enter">Any business, bookable by AI.<br> Even the ones that only answer the phone.</p>
        <div class="launch-actions enter"><a class="button bright" href="#demo-frame">Try a booking</a><a class="quiet-action" href="/claim/door-demo-business">Your business? Claim it</a></div>
        <p class="hero-facts enter">Works in Claude today. Free to list. Owners pay €1 to €6 per confirmed booking.</p>
      </div>
      <div class="optics" data-finish="ice"><div class="optic-art"><img id="lens-art" src="/edition/assets/ice-lens.webp" alt="" width="1350" height="1350" fetchpriority="high"></div></div>
      </div>
      <button class="sky-control" data-motion-control type="button" aria-label="Pause motion"><span class="motion-icon" aria-hidden="true"></span><span class="motion-word">Pause motion</span></button>
    </section>

    <section class="logo-strip" aria-label="Built with Keenable, CREEM and boat">
      <div class="logo-track">
        <ul class="logo-set" role="list">
          <li class="logo-item"><img class="mark" src="/edition/logos/keenable.png" alt="" width="160" height="94"><b>Keenable</b><span>reads each business’s own website</span></li>
          <li class="logo-item"><img src="/edition/logos/creem.svg" alt="CREEM" width="111" height="24"><span>prepaid wallets, charged per booking</span></li>
          <li class="logo-item"><img src="/edition/logos/boat.svg" alt="boat" width="86" height="24"><span>browsers that fill booking forms</span></li>
        </ul>
        <ul class="logo-set" aria-hidden="true">
          <li class="logo-item"><img class="mark" src="/edition/logos/keenable.png" alt="" width="160" height="94"><b>Keenable</b><span>reads each business’s own website</span></li>
          <li class="logo-item"><img src="/edition/logos/creem.svg" alt="" width="111" height="24"><span>prepaid wallets, charged per booking</span></li>
          <li class="logo-item"><img src="/edition/logos/boat.svg" alt="" width="86" height="24"><span>browsers that fill booking forms</span></li>
        </ul>
      </div>
    </section>

    <section id="how" class="story" aria-labelledby="how-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="how-title">A door for every business.</h2><p class="lede">Your assistant can read the whole web, but it cannot book a place that only answers the phone. FindLand gives every business a door it can use.</p></div>
      <ol class="how-steps">
        <li data-reveal><span data-pixel="find"></span><span class="step-n">1</span><p><b>Found.</b> Keenable reads the business’s own website. Every fact on the listing links to the page it came from.</p></li>
        <li data-reveal><span data-pixel="chat"></span><span class="step-n">2</span><p><b>Asked.</b> You ask your assistant. It compares places through FindLand and checks with you before it books.</p></li>
        <li data-reveal><span data-pixel="answer"></span><span class="step-n">3</span><p><b>Answered.</b> The owner says yes, no or offers another time. The answer comes back to your chat.</p></li>
        <li data-reveal><span data-pixel="paid"></span><span class="step-n">4</span><p><b>Paid on outcome.</b> The business pays only once a confirmed booking passes its cancellation window.</p></li>
      </ol>
    </div></section>

    <section id="channels" class="story" aria-labelledby="channels-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="channels-title">Every way a business already works.</h2><p class="lede">Owners keep their phone, their inbox and their website. FindLand reaches them the easiest way they have.</p></div>
      <ul class="channels">
        <li data-reveal><span data-pixel="chat"></span><p><b>Any AI assistant.</b> One MCP address works in Claude and in any assistant that supports MCP.</p></li>
        <li data-reveal><span data-pixel="link"></span><p><b>A link on their phone.</b> The owner confirms, declines or offers a time on a page made for a phone.</p></li>
        <li data-reveal><span data-pixel="phone"></span><p><b>A phone call.</b> A voice agent calls the owner, says it is an AI booking assistant, and asks one question: can you take it?</p></li>
        <li data-reveal><span data-pixel="form"></span><p><b>Their own web form.</b> Where a form is the only way in, a browser on boat fills it once and keeps a recording.</p></li>
        <li data-reveal><span data-pixel="watch"></span><p><b>Kept true.</b> Keenable watches the page an offer came from and updates the listing when it changes.</p></li>
      </ul>
    </div></section>

    <section id="travel" class="story travel" aria-labelledby="travel-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="travel-title">Starting with travel in Lapland.</h2><p class="lede">Husky farms, sauna houses and aurora guides take most bookings by phone, in the busiest months of their year. Plumbers and electricians come next.</p></div>
      <ul class="asks">
        <li data-reveal>“A husky safari for two in Rovaniemi on Friday morning.”<small>Tours</small></li>
        <li data-reveal>“A private sauna evening for six near Levi.”<small>Wellness</small></li>
        <li data-reveal>“Someone to fix a leaking pipe in Kallio tomorrow.”<small>Next: trades</small></li>
      </ul>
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
        <div id="card-slot"><p class="plain-answer">Northwind Husky Farm offers a two-hour safari. Aurora Sleds has an information-only listing.</p></div>
        <div id="host-actions"></div>
        <div id="confirmation" class="guest-confirm" hidden><h3>Send this request?</h3><p id="request-summary"></p><div><button id="send-request" class="button bright" type="button">Send demo request</button><button id="change-time" class="quiet-action" type="button">Change time</button></div></div>
        <p id="flow-announcement" class="sr-only" aria-live="polite"></p>
        <noscript><p>The interactive cards need JavaScript. This example uses fictional businesses and makes no live requests.</p></noscript>
      </div>
    </div></section>

    <section id="owners" class="business-note" aria-labelledby="owner-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="owner-title">Your phone is<br> the booking desk.</h2><p>Accept a visit, offer a different time, or turn it down. The answer goes straight back to the guest’s chat.</p>
        <div class="owner-actions"><a class="button bright" href="/claim/door-demo-business">Claim your business</a><button id="owner-example" class="quiet-action" type="button">Try an owner’s counteroffer</button></div></div>
      <ul class="owner-lines" data-reveal>
        <li><p><b>New guests from AI assistants.</b> People who ask Claude for a safari can now book yours.</p></li>
        <li><p><b>No new software.</b> Keep your phone, your inbox and your own website.</p></li>
        <li><p><b>Your rules.</b> Set the largest group, the days and the hours. Requests outside them never reach you.</p></li>
        <li><p><b>A listing that stays true.</b> Every fact comes from your own site, with its source shown.</p></li>
        <li><p><b>Off when you want.</b> A paused business answers with facts only.</p></li>
      </ul>
    </div></section>

    <section id="pricing" class="pricing" aria-labelledby="pricing-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="pricing-title">Pay for bookings, not listings.</h2><p class="lede">No subscription and no cut of the guest’s payment. Each confirmed booking costs a fixed fee, set by what a booking is worth to you and shown before you pay.</p>
        <p class="fee-note">Charged from a prepaid CREEM wallet once the cancellation window has passed. A cancelled booking costs nothing.</p></div>
      <dl class="fee-lines" data-reveal>
        <div><dt>Listing</dt><dd>Free</dd></div>
        <div><dt>Requests, questions and declines</dt><dd>Free</dd></div>
        <div><dt>First five bookings</dt><dd>Free</dd></div>
        <div><dt>Bookings under €40<small>A sauna slot, a haircut</small></dt><dd>€1</dd></div>
        <div><dt>Bookings from €40 to €150<small>A guided tour, a call-out</small></dt><dd>€3</dd></div>
        <div><dt>Bookings over €150<small>A multi-day trip, a big job</small></dt><dd>€6</dd></div>
      </dl>
    </div></section>

    <section id="connect" class="business-note connect-note" aria-labelledby="connect-title"><div class="wrap business-grid">
      <div data-reveal><h2 id="connect-title">Book for real<br> from your chat.</h2><p>Add FindLand to Claude. It finds real businesses, reads their own websites and sends your request to the owner.</p></div>
      <ol class="connect-steps" data-reveal>
        <li><span>In Claude, open Settings, then Connectors, then Add custom connector.</span></li>
        <li><span>Paste this address.<span class="mcp-url"><code id="mcp-url">https://<wbr>mcp.findland.app/mcp</code><button class="quiet-action" type="button" id="copy-mcp" aria-label="Copy the MCP address">Copy</button></span></span></li>
        <li><span>Ask: “Find a husky safari for two in Rovaniemi on Friday.”</span></li>
        <li><span>Another assistant? Add the same address wherever it accepts an MCP server. Agents can read <a href="/llms.txt">llms.txt</a>.</span></li>
      </ol>
    </div></section>
  </main>
  <dialog id="source-dialog" aria-labelledby="source-title"><div class="source-heading"><h2 id="source-title">Listing source</h2><button class="quiet-action" type="button" id="close-source">Close</button></div><p id="source-address"></p><ul id="source-facts"></ul><p class="fixture-note">From the sample business record.</p></dialog>
  <footer><div class="wrap footer-row"><a href="/" aria-label="FindLand home"><img src="/edition/assets/findland.svg" alt="FindLand" width="110" height="25"></a>
    <nav class="footer-links" aria-label="Footer"><a href="/live">Live screen</a><a href="/claim/door-demo-business">Owner page</a><a href="/chat">Chat</a><a href="/llms.txt">llms.txt</a></nav>
    <button class="quiet-action" data-motion-control type="button">Pause motion</button></div></footer>
</body></html>`;

export function GET() {
  return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
}
