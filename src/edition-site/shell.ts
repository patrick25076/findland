// The public FindLand pages (/, /how-it-works, /pricing, /map) share one head, nav and footer.
// Each page is static HTML; styles, scripts and images live in public/edition.

const SITE = "https://findland.app";

// Opens Claude's "Add custom connector" window with FindLand's name and address filled in; the person presses Add.
export const ADD_TO_CLAUDE = "https://claude.ai/customize/connectors?modal=add-custom-connector&amp;connectorName=FindLand&amp;connectorUrl=https%3A%2F%2Fmcp.findland.app%2Fmcp";

export type PageOptions = {
  path: string;
  title: string;
  description: string;
  body: string;
  scripts?: string[];
  bodyClass?: string;
};

const ICON_PATHS: Record<string, string> = {
  find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  chat: '<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>',
  answer: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="m8 12.5 2.8 2.8L16.5 9"/>',
  paid: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.6a4 4 0 1 0 0 6.8M7.5 11h6M7.5 13.4h6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.5 18.5h3"/>',
  form: '<rect x="3.5" y="3.5" width="17" height="13" rx="1.5"/><path d="M7 8h10M7 11.5h6"/><path d="m14 14 6 2.5-2.6.9-.9 2.6z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  watch: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  map: '<path d="M9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2v-13l-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};

export function icon(name: keyof typeof ICON_PATHS | string): string {
  return `<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name] ?? ""}</svg>`;
}

const LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE}/#org`, name: "FindLand", url: `${SITE}/`, logo: `${SITE}/edition/assets/findland.svg` },
    { "@type": "WebSite", name: "FindLand", url: `${SITE}/`, publisher: { "@id": `${SITE}/#org` } },
    {
      "@type": "SoftwareApplication",
      name: "FindLand",
      url: `${SITE}/`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description:
        "An MCP server that lets AI assistants find and book local businesses that only take bookings by phone. Owners answer from their phone and pay a fixed fee per confirmed booking.",
      offers: { "@type": "Offer", price: "3", priceCurrency: "EUR", description: "EUR 3 per confirmed booking. On bookings over EUR 150, 2% of the booking, up to EUR 8. You see the exact fee before you say yes. Your first 5 bookings are free. Nothing for requests, questions or bookings you decline." },
    },
  ],
});

export function nav(path: string): string {
  const links: [string, string][] = [
    ["/how-it-works", "How it works"],
    ["/features", "Features"],
    ["/pricing", "Pricing"],
    ["/map", "Live map"],
    ["/owners", "For owners"],
    ["/vision", "Vision"],
    ["/guides", "Blog"],
  ];
  const item = ([href, label]: [string, string]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<header class="masthead">
    <div class="wrap nav-row">
      <a class="brand-home" href="/" aria-label="FindLand home"><img class="nav-logo" src="/edition/assets/findland.svg" alt="FindLand" width="118" height="27"></a>
      <nav aria-label="Main navigation">${links.map(item).join("")}</nav>
      <a class="nav-cta" href="/connect" data-copy-mcp="chatgpt">Add to ChatGPT</a><button class="menu-button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><span></span><span></span></button>
    </div>
    <nav id="mobile-menu" class="mobile-menu" aria-label="Mobile navigation" hidden>${links.map(item).join("")}<a href="/#connect">Connect</a></nav>
  </header>`;
}

export const FOOTER = `<footer><div class="wrap footer-row"><a href="/" aria-label="FindLand home"><img src="/edition/assets/findland.svg" alt="FindLand" width="110" height="25"></a>
    <nav class="footer-links" aria-label="Footer"><a href="/how-it-works">How it works</a><a href="/features">Features</a><a href="/pricing">Pricing</a><a href="/map">Live map</a><a href="/live">Live screen</a><a href="/owners">For owners</a><a href="/vision">Vision</a><a href="/guides">Blog</a><a href="/llms.txt">llms.txt</a><a href="/agents.md">agents.md</a></nav>
    <button class="quiet-action" data-motion-control type="button">Pause motion</button></div>
    <div class="wrap footer-note"><p><b>Data and answers.</b> FindLand reads open data and businesses’ own pages, and shows each fact with its source and the time it was read. Sources can be wrong, late or change without notice, and an assistant can misread them. Treat every answer as information to check with the business or the official source before you rely on it. Ice, road, weather and aurora readings are measurements at one place and time, never a safety promise. A booking is between the traveller and the business.</p></div></footer>`;

export function page(o: PageOptions): Response {
  const url = `${SITE}${o.path === "/" ? "/" : o.path}`;
  const scripts = ["/edition/main.js", "/edition/edition-sky.js", ...(o.scripts ?? []).filter((x) => x !== "/edition/edition-sky.js" && x !== "/edition/connect.js"), "/edition/connect.js", "/edition/story.js", "/edition/snow.js", "/edition/bg.js", "/edition/webmcp.js"]
    .map((s) => `<script defer src="${s}"></script>`)
    .join("");
  const html = `<!doctype html>
<html lang="en" data-type="software">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${o.title}</title>
  <meta name="description" content="${o.description}">
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#05070c"><meta name="color-scheme" content="dark">
  <meta property="og:type" content="website"><meta property="og:site_name" content="FindLand"><meta property="og:url" content="${url}">
  <meta property="og:title" content="${o.title}"><meta property="og:description" content="${o.description}">
  <meta property="og:image" content="${SITE}/edition/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="The FindLand wordmark over a night sky with three glass lenses">
  <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${o.title}">
  <meta name="twitter:description" content="${o.description}"><meta name="twitter:image" content="${SITE}/edition/og.jpg">
  <link rel="icon" href="/favicon.ico?v=2" sizes="48x48"><link rel="icon" href="/edition/assets/favicon-f.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/edition/assets/touch-icon-wordmark.png">
  <link rel="alternate" type="text/plain" href="/llms.txt" title="FindLand for language models">
  <link rel="preload" href="/edition/assets/bricolage.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/edition/styles.css"><link rel="stylesheet" href="/edition/edition.css"><link rel="stylesheet" href="/edition/story.css">
  <script type="application/ld+json">${LD}</script>
  ${scripts}
</head>
<body class="edition${o.bodyClass ? " " + o.bodyClass : ""}">
  <div class="sky-field" aria-hidden="true"><canvas id="pixel-night"></canvas></div>
  <a class="skip" href="#main">Skip to content</a>
  ${nav(o.path)}
  <main id="main">
${o.body}
  </main>
  ${FOOTER}
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

// The four steps and five channels, shared by the home page and /how-it-works.
export const STEPS = `<ol class="how-steps">
        <li data-reveal>${icon("find")}<span class="step-n">1</span><p><b>Found.</b> Keenable reads the business’s own website. Every fact on the listing links to the page it came from.</p></li>
        <li data-reveal>${icon("chat")}<span class="step-n">2</span><p><b>Asked.</b> You ask your assistant. It compares places through FindLand and sends a request only when you ask it to book.</p></li>
        <li data-reveal>${icon("answer")}<span class="step-n">3</span><p><b>Answered.</b> The owner says yes, no or offers another time. The answer comes back to your chat.</p></li>
        <li data-reveal>${icon("paid")}<span class="step-n">4</span><p><b>Paid on outcome.</b> The business pays only once a confirmed booking passes its cancellation window.</p></li>
      </ol>`;

export const CHANNELS = `<ul class="channels">
        <li data-reveal>${icon("chat")}<p><b>Any AI assistant.</b> One MCP address works in Claude, ChatGPT and any assistant that supports MCP.</p></li>
        <li data-reveal>${icon("link")}<p><b>A link on their phone.</b> The owner confirms, declines or offers a time on a page made for a phone.</p></li>
        <li data-reveal>${icon("phone")}<p><b>A phone call.</b> A voice agent calls the owner, says it is an AI booking assistant, and asks one question: can you take it?</p></li>
        <li data-reveal>${icon("form")}<p><b>Their own web form.</b> Where a form is the only way in, a browser on boat fills it once and keeps a recording.</p></li>
        <li data-reveal>${icon("watch")}<p><b>Kept true.</b> Keenable watches the page an offer came from and updates the listing when it changes.</p></li>
      </ul>`;

export const FEES = `<dl class="fee-lines" data-reveal>
        <div><dt>Listing</dt><dd>Free</dd></div>
        <div><dt>Requests and questions</dt><dd>Free</dd></div>
        <div><dt>Bookings the business declines</dt><dd>Free</dd></div>
        <div><dt>Your first 5 bookings</dt><dd>Free</dd></div>
        <div><dt>Each confirmed booking<small>A €40 sauna evening, a €150 husky ride</small></dt><dd>€3</dd></div>
        <div><dt>Bookings over €150<small>2% of the booking, up to €8. A €400 family ride: €8</small></dt><dd>2%</dd></div>
      </dl>`;
