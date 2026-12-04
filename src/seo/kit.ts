// The frame of every search page under /rovaniemi/<topic>. Rules: docs/SEO-PAGES.md. Look: docs/brand/BRAND-GUIDE.md.
// It wraps the site shell, counts the sourced facts and refuses to publish a page that has too few.
import { icon, page } from "@/edition-site/shell";

export const SITE = "https://findland.app";
/** A page with fewer sourced facts than this answers 404. */
export const MIN_FACTS = 5;

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const isWeb = (url?: string) => Boolean(url && /^https?:\/\//.test(url));
const isTime = (iso?: string) => Boolean(iso && !Number.isNaN(Date.parse(iso)));

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", day: "numeric", month: "long", year: "numeric" });
/** "read 4 Dec 2026, 10:04" in Finnish time. */
export const readAt = (iso: string) => `read ${timeFmt.format(new Date(iso))}`;
/** "4 December 2026" in Finnish time. */
export const dayOf = (iso: string) => dayFmt.format(new Date(iso));
export const eur = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const siteOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "source";
  }
};

/** A link to someone else's site. Never passes our weight on, never opens in the same tab. */
export const link = (url: string | undefined, text: string) =>
  isWeb(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener nofollow">${esc(text)}</a>` : esc(text);

/** One source with the time it was read: the mark the checker counts. */
export const source = (url: string, iso: string, name = siteOf(url)) =>
  `<span class="fl-source" data-read="${esc(iso)}">${link(url, name)}, ${readAt(iso)}</span>`;

/** The small grey line under a block of facts. */
export const sourceLine = (items: { url: string; readAt: string; name?: string }[]) =>
  `<p class="fl-src">${items.length > 1 ? "Sources" : "Source"}: ${items.map((s) => source(s.url, s.readAt, s.name)).join(" · ")}</p>`;

export type Fact = { label: string; value: string; sourceUrl: string; readAt: string; sourceName?: string };
export const fact = (label: string, value: string, sourceUrl: string, readAt: string, sourceName?: string): Fact => ({ label, value, sourceUrl, readAt, sourceName });
/** Only facts with a web address and a real time count. */
export const sourced = (facts: Fact[]) => facts.filter((f) => isWeb(f.sourceUrl) && isTime(f.readAt));

export type Related = { href: string; label: string; about: string };

export type SeoPage = {
  /** The folder name under src/app/rovaniemi. */
  slug: string;
  /** Page title: the question or its answer with the place, at most 65 characters. */
  title: string;
  /** 70 to 160 characters. */
  description: string;
  /** The h1: one clear question. */
  question: string;
  /** The answer in plain text with numbers. Shown first. */
  answer: string;
  facts: Fact[];
  /** builtAt of the newest data on the page. Never the time of the request. */
  updated: string;
  /** The sections, as HTML. Escape every value with esc(). */
  body: string;
  related: Related[];
  /** Structured data objects. Only what is visibly on the page. No ratings. */
  ld?: object[];
};

export const ldBreadcrumb = (slug: string, name: string) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "FindLand", item: `${SITE}/` },
    { "@type": "ListItem", position: 2, name, item: `${SITE}/rovaniemi/${slug}` },
  ],
});

/** A list of offers that are in a table on the page: the same names and the same prices. */
export const ldOfferList = (name: string, offers: { name: string; seller: string; price: number; currency: string; url: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  numberOfItems: offers.length,
  itemListElement: offers.map((o, i) => ({
    "@type": "ListItem",
    position: i + 1,
    item: { "@type": "Offer", name: o.name, price: o.price, priceCurrency: o.currency, url: o.url, offeredBy: { "@type": "Organization", name: o.seller } },
  })),
});

const STYLE = `<style>
.fl-seo .wrap{max-width:1180px}
.fl-seo .page-head h1{max-width:20ch;font-size:clamp(2.4rem,4.6vw,4.6rem)}
.fl-seo .page-head .lede{max-width:62ch;margin-top:1.2rem}
.fl-crumb{color:var(--quiet);font-size:.85rem;margin-bottom:1rem}.fl-crumb a{text-decoration:underline;text-underline-offset:3px}
.fl-seo .fl-act{margin-top:1.6rem;justify-content:flex-start}
.fl-sec{border-top:1px solid var(--line);padding:clamp(40px,5vw,72px) 0}
.fl-sec h2{font:800 clamp(1.7rem,2.6vw,2.6rem)/1.05 var(--display);letter-spacing:-.03em;margin-bottom:1rem}
.fl-text{max-width:80ch;color:#cdd3cd;margin:.6rem 0}
.fl-text a,.fl-list a,.fl-table a,.fl-src a{text-decoration:underline;text-underline-offset:3px}
.fl-src,.fl-src a{color:#8f9aa3;font-size:.78rem}.fl-src{margin-top:.8rem;max-width:100ch}
.fl-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:18px;padding:0;margin:1rem 0;list-style:none}
.fl-card{border:1px solid var(--line);border-radius:18px;padding:22px;background:#0c1116b8}
.fl-card h3{font:500 .85rem var(--ui);color:var(--quiet);text-transform:uppercase;letter-spacing:.06em}
.fl-card p{color:#cdd3cd;font-size:.95rem;margin:.4rem 0}
.fl-card .fl-big{font:800 2.3rem/1.05 var(--display);margin:.5rem 0 .2rem;color:var(--aurora)}
.fl-card .fl-src,.fl-card .fl-src a{color:#8f9aa3;font-size:.78rem}
.fl-list{list-style:none;padding:0;margin:1rem 0;display:grid;gap:0;max-width:980px}
.fl-list li{display:flex;flex-wrap:wrap;gap:.3rem 1rem;justify-content:space-between;padding:.8rem 0;border-top:1px solid var(--line)}
.fl-list small{color:var(--quiet);flex-basis:100%}
.fl-scroll{overflow-x:auto}
.fl-table{border-collapse:collapse;width:100%;font-size:.92rem}
.fl-table th,.fl-table td{text-align:left;vertical-align:top;padding:.6rem .6rem;border-top:1px solid var(--line)}
.fl-table th{color:var(--quiet);font-weight:500}.fl-table td small{display:block;color:#8f9aa3;font-size:.78rem}
.fl-table .fl-price{font-weight:600;white-space:nowrap;color:var(--ink)}
.fl-table td{min-width:7.5rem}
.fl-seo .page-links{margin-top:1rem}
</style>`;

const notPublished = (why: string) =>
  new Response(`This page is not published. ${why}`, { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });

export function seoPage(o: SeoPage): Response {
  const good = sourced(o.facts);
  if (good.length < MIN_FACTS) return notPublished(`It has ${good.length} sourced facts and needs ${MIN_FACTS}.`);
  const url = `${SITE}/rovaniemi/${o.slug}`;
  const ld = [
    { "@context": "https://schema.org", "@type": "WebPage", "@id": url, url, name: o.title, description: o.description, inLanguage: "en", dateModified: o.updated, publisher: { "@id": `${SITE}/#org` } },
    ldBreadcrumb(o.slug, o.question),
    ...(o.ld ?? []),
  ];
  const body = `${STYLE}
    <section class="page-head" aria-labelledby="fl-title"><div class="wrap">
      <p class="fl-crumb"><a href="/">FindLand</a> / Rovaniemi</p>
      <h1 id="fl-title">${esc(o.question)}</h1>
      <p class="lede">${esc(o.answer)}</p>
      <div class="page-cta-row fl-act"><a class="button bright" href="/connect">Ask your assistant with FindLand</a><a class="button ghost" href="#fl-sources">See the sources</a></div>
    </div></section>
${o.body}
    <section class="fl-sec" aria-labelledby="fl-more"><div class="wrap">
      <h2 id="fl-more">More for your trip.</h2>
      <ul class="page-links">${o.related.map((r) => `<li><a href="${esc(r.href)}">${icon("find")}<span><b>${esc(r.label)}</b>${esc(r.about)}</span>${icon("arrow")}</a></li>`).join("")}</ul>
    </div></section>
    <section class="fl-sec" id="fl-sources" data-facts="${good.length}" aria-labelledby="fl-sources-title"><div class="wrap">
      <h2 id="fl-sources-title">Where the numbers come from.</h2>
      <p class="fl-text">Every number on this page was read from the page named next to it. Nothing is estimated. Prices can change after we read them: the operator's own page is always right.</p>
      <ul class="fl-list">${good.map((f) => `<li><span>${esc(f.label)}</span><span>${esc(f.value)}</span><small>${source(f.sourceUrl, f.readAt, f.sourceName)}</small></li>`).join("")}</ul>
      <p class="fl-text">Data on this page was last built on ${dayOf(o.updated)}.</p>
    </div></section>
    ${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, "\\u003c")}</script>`).join("")}
`;
  return page({ path: `/rovaniemi/${o.slug}`, title: o.title, description: o.description, body, bodyClass: "fl-seo" });
}
