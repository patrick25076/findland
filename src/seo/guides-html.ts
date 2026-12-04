// The look of /guides and /guides/<slug>: the site shell (page()), the brand classes and the tokens from
// docs/brand/BRAND-GUIDE.md. The words come from data/seo/articles; nothing here changes them.
import { page } from "@/edition-site/shell";
import { dayOf, esc, readAt, siteOf } from "@/seo/kit";
import { articleJsonLd, guideUrl, serializeJsonLd, SITE_URL } from "@/seo/articles";
import type { PublishedArticle } from "@/seo/article-schema";
import { groupGuides, guideCategory, locationAnchor } from "@/seo/guide-groups.mjs";

const STYLE = `<style>
.gd .wrap{max-width:1180px}
.gd .page-head h1{max-width:22ch;font-size:clamp(2.1rem,4.2vw,3.8rem)}
.gd.gd-index .page-head h1{max-width:14ch;font-size:clamp(3rem,6vw,6.4rem);line-height:.95;letter-spacing:-.045em}
.gd .page-head .lede{max-width:56ch;margin-top:1.2rem}
.gd .fl-act{margin-top:1.8rem;justify-content:flex-start}
.gd-eyebrow{font:500 .85rem var(--ui);color:var(--quiet);text-transform:uppercase;letter-spacing:.06em;margin-bottom:1rem}
.gd-eyebrow a{text-decoration:underline;text-underline-offset:3px}
.gd-stats{display:flex;flex-wrap:wrap;gap:1.2rem 2.4rem;margin:2rem 0 0;padding:0;list-style:none}
.gd-stats b{display:block;font:800 2.3rem/1 var(--display);color:var(--aurora)}
.gd-stats span{font:500 .85rem var(--ui);color:var(--quiet);text-transform:uppercase;letter-spacing:.06em}
.gd-sec{border-top:1px solid var(--line);padding:clamp(40px,5vw,72px) 0}
.gd-sec h2{font:800 clamp(1.7rem,2.6vw,2.6rem)/1.05 var(--display);letter-spacing:-.03em;margin-bottom:1rem}
.gd-sec>.wrap>p.gd-sub{max-width:62ch;color:#c9cfc8;font:400 clamp(1.1rem,1.45vw,1.5rem)/1.4 var(--text)}
.gd-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.4rem 1.5rem}
.gd-count{font:500 .74rem var(--ui);color:var(--quiet);border:1px solid var(--line);border-radius:100px;padding:.35rem .9rem}
.gd-chips{display:flex;flex-wrap:wrap;gap:10px;margin-top:1.8rem}
.gd-chips a{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;padding:0 18px;border:1px solid var(--line);border-radius:100px;font:500 .84rem var(--ui);color:#cdd3cd;background:#0c1116b8;transition:border-color .2s,transform .2s var(--ease)}
.gd-chips a b{font-weight:500;color:var(--quiet)}
.gd-chips a:hover{color:var(--ink);border-color:#e4efe44d;transform:translateY(-1px)}
.gd-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:18px;padding:0;margin:1.4rem 0 0;list-style:none}
.gd-card{display:flex;flex-direction:column;height:100%;padding:22px;background:var(--glass);border:1px solid var(--glass-edge);border-radius:20px;box-shadow:var(--glass-shadow);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);transition:border-color .25s,transform .25s var(--ease)}
.gd-card:hover{border-color:#e4efe45c;transform:translateY(-2px)}
.gd-card .gd-k{font:500 .85rem var(--ui);color:var(--quiet);text-transform:uppercase;letter-spacing:.06em}
.gd-card h3{font:800 1.3rem/1.15 var(--display);letter-spacing:-.025em;margin:.7rem 0}
.gd-card h3 a{text-decoration:none}.gd-card h3 a:before{content:"";position:absolute;inset:0}
.gd-card{position:relative}
.gd-card h3 a:hover{text-decoration:underline;text-underline-offset:3px}
.gd-card h3 a:focus-visible{outline:2px solid #b8d1ff;outline-offset:4px}
.gd-card p{color:#cdd3cd;font-size:.95rem;line-height:1.5;margin:0 0 1.1rem;flex:1}
.gd-card .gd-foot{color:#8f9aa3;font-size:.78rem}
.gd-feat .gd-cards{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}
.gd-feat .gd-card{padding:28px}
.gd-feat .gd-card h3{font-size:clamp(1.4rem,1.8vw,1.8rem)}
.gd-feat .gd-card p{font:400 1.05rem/1.45 var(--text);color:#c9cfc8}
.gd-places{padding:0;margin:1.2rem 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:2rem}
.gd-places h3{font:500 .85rem var(--ui);color:var(--quiet);text-transform:uppercase;letter-spacing:.06em;margin-bottom:.4rem}
.gd-places ul{list-style:none;padding:0;margin:0}
.gd-places li a{display:inline-block;padding:.55rem 0;color:#cdd3cd;text-decoration:underline;text-underline-offset:3px}
.gd-art{display:grid;grid-template-columns:minmax(0,1fr);gap:0}
.gd-meta{margin:1.8rem 0 0;max-width:68ch;border:1px solid var(--line);border-radius:18px;background:#0c1116b8;padding:6px 22px}
.gd-meta div{display:flex;justify-content:space-between;gap:1rem;padding:.75rem 0;border-top:1px solid var(--line)}
.gd-meta div:first-child{border-top:0}
.gd-meta dt{color:var(--quiet);font-size:.9rem}.gd-meta dd{margin:0;font:500 .95rem var(--ui);text-align:right}
.gd-meta a{text-decoration:underline;text-underline-offset:3px}
.gd-body{max-width:68ch}
.gd-body h2{font:800 clamp(1.5rem,2.2vw,2.1rem)/1.1 var(--display);letter-spacing:-.03em;margin:0 0 .8rem}
.gd-body p{color:#cdd3cd;font-size:1.0625rem;line-height:1.7;margin:.9rem 0;max-width:68ch}
.gd-body p.gd-intro{font:400 clamp(1.15rem,1.5vw,1.45rem)/1.5 var(--text);color:#d6dcd6}
.gd-note{color:#8f9aa3;font-size:.85rem}
.gd-cite{display:inline-block;min-width:1.7em;padding:.05em .3em;margin-left:.25em;border:1px solid var(--line);border-radius:100px;color:var(--quiet);font-size:.72rem;line-height:1.5;text-align:center;text-decoration:none;vertical-align:.12em}
.gd-cite:hover{color:var(--ink);border-color:#e4efe44d}
.gd-toc{border:1px solid var(--line);border-radius:18px;padding:22px;background:#0c1116b8;max-width:68ch;margin-top:1.6rem}
.gd-toc h2{font:500 .85rem var(--ui)!important;color:var(--quiet);text-transform:uppercase;letter-spacing:.06em;margin:0 0 .6rem!important}
.gd-toc ol{margin:0;padding-left:1.2rem;display:grid;gap:.1rem}
.gd-toc a{display:inline-block;padding:.5rem 0;text-decoration:underline;text-underline-offset:3px}
.gd-glass{border:1px solid var(--glass-edge);border-radius:20px;padding:clamp(24px,3.4vw,40px);background:var(--glass);box-shadow:var(--glass-shadow);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
.gd-glass h2{margin-bottom:.6rem!important}.gd-glass p{color:#c9cfc8;font:400 clamp(1.1rem,1.45vw,1.4rem)/1.4 var(--text);max-width:52ch;margin:.6rem 0 1.4rem}
.gd-srcbox{border:1px solid var(--line);border-radius:18px;background:#0c1116b8;padding:8px 22px 14px;max-width:980px}
.gd-srcs{list-style:none;counter-reset:s;padding:0;margin:0}
.gd-srcs li{counter-increment:s;display:grid;grid-template-columns:2.2rem minmax(0,1fr);gap:.2rem .6rem;padding:.9rem 0;border-top:1px solid var(--line)}
.gd-srcs li:first-child{border-top:0}
.gd-srcs li:before{content:"[" counter(s) "]";color:var(--quiet);font-size:.85rem}
.gd-srcs a{text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
.gd-srcs small{grid-column:2;color:#8f9aa3;font-size:.78rem}
.gd-srcs li:target{background:#ffffff0b}
.gd-biz{list-style:none;padding:0;margin:1.2rem 0 0;display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(290px,1fr))}
.gd-biz li{border:1px solid var(--line);border-radius:18px;padding:22px;background:#0c1116b8}
.gd-biz h3{font:800 1.15rem/1.2 var(--display);letter-spacing:-.02em;margin-bottom:.4rem}
.gd-biz h3 a{text-decoration:underline;text-underline-offset:3px}
.gd-biz p{color:#cdd3cd;font-size:.95rem;margin:.4rem 0}
.gd :target{scroll-margin-top:96px}
@media(max-width:560px){.gd-meta div{flex-direction:column;gap:.1rem}.gd-meta dd{text-align:left}.gd-stats{gap:1rem 1.8rem}}
</style>`;

const WORDS = /\S+/g;
/** Reading time from the words a reader sees: 200 words a minute, at least 1. */
export function readingMinutes(a: PublishedArticle): number {
  const text = [a.intro, a.selectionCriteria, ...a.sections.flatMap((s) => s.paragraphs.map((p) => p.text)), ...a.businesses.map((b) => b.summary)].join(" ");
  return Math.max(1, Math.round((text.match(WORDS)?.length ?? 0) / 200));
}

/** The short text for cards, the lede and the page description. Some stored descriptions stop in mid sentence:
 * then the first whole sentences of the intro are used. Nothing is rewritten. */
export function blurb(a: PublishedArticle): string {
  const d = a.description.trim();
  if (/[.!?]$/.test(d)) return d;
  const sentences = a.intro.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [];
  let out = "";
  for (const s of sentences) {
    if ((out + s).trim().length > 200) break;
    out += s;
  }
  return out.trim() || d.replace(/\s+\S*$/, "") + "…";
}

const withSite = (t: string) => (t.length <= 56 ? `${t} | FindLand` : t);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const label = (a: PublishedArticle) => (a.city === "Lapland" ? "Lapland" : a.city);

function card(a: PublishedArticle): string {
  return `<li><article class="gd-card" data-reveal>
    <span class="gd-k">${esc(label(a))} · ${esc(cap(a.category.replace(/-/g, " ")))}</span>
    <h3><a href="/guides/${esc(a.slug)}">${esc(a.title)}</a></h3>
    <p>${esc(blurb(a))}</p>
    <span class="gd-foot"><time datetime="${esc(a.publishAt)}">${dayOf(a.publishAt)}</time> · ${readingMinutes(a)} min read · ${a.sources.length} sources</span>
  </article></li>`;
}

export function guidesIndex(articles: PublishedArticle[]): Response {
  const n = articles.length;
  const groups = groupGuides(articles).filter((g: { articles: PublishedArticle[] }) => g.articles.length > 0);
  const places = [...new Set(articles.map((a) => a.city))].sort();
  const title = "Lapland travel guides: flights, trains, stays and tours";
  const description = n
    ? `${n} guides to planning a Finnish Lapland trip: flights, trains, places to stay, local tours and restaurants. Each one lists its sources.`
    : "Guides to planning a Finnish Lapland trip are coming soon.";
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", "@id": `${SITE_URL}/guides`, url: `${SITE_URL}/guides`, name: title, description, inLanguage: "en", publisher: { "@id": `${SITE_URL}/#org` } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "FindLand", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Lapland travel guides", item: `${SITE_URL}/guides` },
    ] },
  ];
  const pick = (key: string) => groups.find((g: { key: string }) => g.key === key)?.articles[0] as PublishedArticle | undefined;
  const feat = ["flights", "stays", "experiences"].map(pick).filter((x): x is PublishedArticle => Boolean(x));
  const body = `${STYLE}
    <section class="page-head" aria-labelledby="gd-title"><div class="wrap">
      <p class="gd-eyebrow"><a href="/">FindLand</a> / Blog</p>
      <h1 id="gd-title">Lapland travel guides.</h1>
      <p class="lede">${n ? `${n} guides on getting to Lapland, where to stay and what to do. Each one names the pages it comes from, so you can check them.` : "New guides are on the way."}</p>
      <div class="page-cta-row fl-act"><a class="button bright" href="/connect">Ask FindLand in your ChatGPT or Claude</a>${n ? `<a class="button ghost" href="#gd-topics">Browse the guides</a>` : ""}</div>
      ${n ? `<ul class="gd-stats"><li><b>${n}</b><span>guides</span></li><li><b>${groups.length}</b><span>topics</span></li><li><b>${articles.reduce((t, a) => t + a.sources.length, 0)}</b><span>source links</span></li></ul>` : ""}
      ${n ? `<nav class="gd-chips" aria-label="Topics">${groups.map((g: { key: string; label: string; articles: PublishedArticle[] }) => `<a class="chip" href="#topic-${esc(g.key)}">${esc(g.label)} <b>${g.articles.length}</b></a>`).join("")}</nav>` : ""}
    </div></section>
    <span id="gd-topics"></span>
    ${feat.length ? `<section class="gd-sec gd-feat" aria-labelledby="gd-start"><div class="wrap">
      <h2 id="gd-start">Start here.</h2>
      <p class="gd-sub">Three guides to begin with, one each from flights, places to stay and local experiences.</p>
      <ul class="gd-cards">${feat.map(card).join("")}</ul>
    </div></section>` : ""}
    ${groups.map((g: { key: string; label: string; description: string; articles: PublishedArticle[] }) => `<section class="gd-sec" id="topic-${esc(g.key)}" aria-labelledby="h-${esc(g.key)}"><div class="wrap">
      <div class="gd-head"><h2 id="h-${esc(g.key)}">${esc(g.label)}.</h2><span class="gd-count">${g.articles.length} ${g.articles.length === 1 ? "guide" : "guides"}</span></div>
      <p class="gd-sub">${esc(g.description)}</p>
      <ul class="gd-cards">${g.articles.map(card).join("")}</ul>
    </div></section>`).join("")}
    ${places.length > 1 ? `<section class="gd-sec" aria-labelledby="gd-places"><div class="wrap">
      <h2 id="gd-places">By place.</h2>
      <div class="gd-places">${places.map((c) => `<section id="${esc(locationAnchor(c))}"><h3>${esc(c)}</h3><ul>${articles.filter((a) => a.city === c).map((a) => `<li><a href="/guides/${esc(a.slug)}">${esc(a.title)}</a></li>`).join("")}</ul></section>`).join("")}</div>
    </div></section>` : ""}
    <section class="gd-sec" aria-labelledby="gd-end"><div class="wrap">
      <div class="gd-glass"><h2 id="gd-end">Ask about it in your own chat.</h2>
      <p>FindLand works inside ChatGPT and Claude. It reads the pages of local businesses and shows each fact with its source and the time it was read. It does not sell flights or train tickets: these guides tell you what to compare.</p>
      <a class="button bright" href="/connect">Ask FindLand in your ChatGPT or Claude</a></div>
    </div></section>
    ${ld.map((x) => `<script type="application/ld+json">${serializeJsonLd(x)}</script>`).join("")}
`;
  return page({ path: "/guides", title: esc(title), description: esc(description), body, bodyClass: "gd gd-index" });
}

function related(a: PublishedArticle, all: PublishedArticle[]): PublishedArticle[] {
  const cat = guideCategory(a);
  const others = all.filter((x) => x.slug !== a.slug);
  const score = (x: PublishedArticle) => (guideCategory(x) === cat ? 2 : 0) + (x.city === a.city ? 1 : 0);
  return others
    .map((x, i) => ({ x, i, s: score(x) }))
    .sort((p, q) => q.s - p.s || p.i - q.i)
    .slice(0, 3)
    .map((r) => r.x);
}

const bookingLabels: Record<string, string> = {
  phone: "Bookings by phone",
  email: "Bookings by email",
  form: "Bookings through a web form",
  online: "Online booking",
  unknown: "Check the business's own site for booking details",
};

export function guideArticle(a: PublishedArticle, all: PublishedArticle[]): Response {
  const num = new Map(a.sources.map((s, i) => [s.id, i + 1]));
  const cites = (ids: string[]) =>
    [...new Set(ids)].map((id) => `<a class="gd-cite" href="#source-${esc(id)}" aria-label="Source ${num.get(id)}">${num.get(id)}</a>`).join("");
  const desc = blurb(a);
  const mins = readingMinutes(a);
  const ld = [
    { ...articleJsonLd(a), description: desc },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "FindLand", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Lapland travel guides", item: `${SITE_URL}/guides` },
      { "@type": "ListItem", position: 3, name: a.title, item: guideUrl(a.slug) },
    ] },
  ];
  const rel = related(a, all);
  const body = `${STYLE}
    <section class="page-head" aria-labelledby="gd-title"><div class="wrap">
      <p class="gd-eyebrow"><a href="/">FindLand</a> / <a href="/guides">Blog</a></p>
      <h1 id="gd-title">${esc(a.title)}</h1>
      <p class="lede">${esc(desc)}</p>
      <dl class="gd-meta"><div><dt>Place</dt><dd>${esc(label(a))}, ${esc(a.country)}</dd></div><div><dt>Reading time</dt><dd>${mins} min</dd></div><div><dt>Published</dt><dd><time datetime="${esc(a.publishAt)}">${dayOf(a.publishAt)}</time></dd></div><div><dt>Sources checked</dt><dd><time datetime="${esc(a.researchedAt)}">${dayOf(a.researchedAt)}</time>, <a href="#sources">${a.sources.length} sources</a></dd></div></dl>
      <div class="page-cta-row fl-act"><a class="button bright" href="/connect">Ask FindLand in your ChatGPT or Claude</a><a class="button ghost" href="#sources">See the sources</a></div>
    </div></section>
    <section class="gd-sec" aria-labelledby="gd-use"><div class="wrap"><div class="gd-body">
      <p class="gd-intro">${esc(a.intro)}</p>
      <h2 id="gd-use">How to use this guide.</h2>
      <p>${esc(a.selectionCriteria)}</p>
      <p class="gd-note">Prices, schedules and availability can change. Check the linked provider before you book.</p>
      <nav class="gd-toc" aria-label="In this guide"><h2>In this guide</h2><ol>${a.sections.map((s, i) => `<li><a href="#section-${i}">${esc(s.heading)}</a></li>`).join("")}</ol></nav>
    </div></div></section>
    ${a.sections.map((s, i) => `<section class="gd-sec" id="section-${i}" aria-labelledby="h-${i}"><div class="wrap"><div class="gd-body">
      <h2 id="h-${i}">${esc(s.heading)}</h2>
      ${s.paragraphs.map((p) => `<p>${esc(p.text)}${cites(p.sourceIds)}</p>`).join("")}
    </div></div></section>`).join("")}
    ${a.businesses.length ? `<section class="gd-sec" aria-labelledby="gd-biz"><div class="wrap">
      <h2 id="gd-biz">Places and providers in this guide.</h2>
      <ul class="gd-biz">${a.businesses.map((b) => `<li><h3><a href="${esc(b.website)}" target="_blank" rel="noopener nofollow">${esc(b.name)}</a></h3><p>${esc(b.summary)}${cites(b.sourceIds)}</p>${b.bookingMethod ? `<p class="gd-note">${esc(bookingLabels[b.bookingMethod])}</p>` : ""}</li>`).join("")}</ul>
    </div></section>` : ""}
    <section class="gd-sec" id="sources" aria-labelledby="gd-src"><div class="wrap">
      <h2 id="gd-src">Sources.</h2>
      <p class="gd-sub gd-note">Every claim above points to the pages below. Sources checked ${esc(readAt(a.researchedAt).replace(/^read /, ""))} Finnish time. The provider's own page is always right.</p>
      <div class="gd-srcbox"><ol class="gd-srcs">${a.sources.map((s) => `<li id="source-${esc(s.id)}"><span><a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.title)}</a></span><small>${esc(siteOf(s.url))}, checked ${esc(readAt(s.checkedAt).replace(/^read /, ""))}</small></li>`).join("")}</ol></div>
    </div></section>
    ${rel.length ? `<section class="gd-sec" aria-labelledby="gd-more"><div class="wrap">
      <h2 id="gd-more">More guides.</h2>
      <ul class="gd-cards">${rel.map(card).join("")}</ul>
      <p class="gd-note" style="margin-top:1.2rem"><a href="/guides" style="text-decoration:underline;text-underline-offset:3px">All ${all.length} guides</a></p>
    </div></section>` : ""}
    <section class="gd-sec" aria-labelledby="gd-act"><div class="wrap">
      <div class="gd-glass"><h2 id="gd-act">Take this trip to your assistant.</h2>
      <p>FindLand works inside ChatGPT and Claude. Ask about local tours, stays and prices in Lapland and get each answer with its source. FindLand does not sell flights or train tickets.</p>
      <a class="button bright" href="/connect">Ask FindLand in your ChatGPT or Claude</a></div>
    </div></section>
    ${ld.map((x) => `<script type="application/ld+json">${serializeJsonLd(x)}</script>`).join("")}
`;
  return page({ path: `/guides/${a.slug}`, title: esc(withSite(a.title)), description: esc(desc), body, bodyClass: "gd" });
}

export function guideNotFound(): Response {
  const res = page({
    path: "/guides",
    title: "Guide not found | FindLand",
    description: "This guide is not published.",
    body: `${STYLE}<section class="page-head"><div class="wrap"><h1>No such guide.</h1><p class="lede">This guide is not published. The list has the ones that are.</p><div class="page-cta-row fl-act"><a class="button bright" href="/guides">See all guides</a></div></div></section>`,
    bodyClass: "gd",
  });
  return new Response(res.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
}
