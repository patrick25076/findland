// findland.app/rovaniemi/husky-safaris: what a husky safari in Rovaniemi costs, from the operators' own pages.
// The worked example for docs/SEO-PAGES.md. Everything is read from stored data, so the page is built once per deploy.
import { cacheLife } from "next/cache";
import { operatorFor } from "@/availability/operators";
import { engineView } from "@/engines/engines";
import { lookupTips, tipView } from "@/intel/tips";
import { allPriceOffers, outlookFor } from "@/prices/outlook";
import { dayOf, esc, eur, fact, ldOfferList, link, seoPage, source, type Fact, type SeoPage } from "@/seo/kit";
import { tagsFor } from "@/tags/filter";

const SLUG = "husky-safaris";

type Outlook = ReturnType<typeof outlookFor>;

const tourName = (o: Outlook) => o.product.replace(/\s*\(.*\)\s*$/, "");
const tourDetail = (o: Outlook) => {
  const d = o.product.match(/\((.*)\)\s*$/)?.[1] ?? "";
  return d ? d[0].toUpperCase() + d.slice(1) : "";
};
// "12.10. – 29.11.2026": the last day of the season as the operator's page writes it.
const seasonEnd = (o: Outlook) => {
  const m = o.now.seasonOnPage?.match(/(\d{2})\.(\d{2})\.(\d{4})\s*$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
};
const priceText = (o: Outlook) => `${/starting from/.test(o.priceMeans) ? "from " : ""}${eur(o.now.price)}`;

function priceRow(o: Outlook): string {
  const year = o.yearAgo ? `${eur(o.yearAgo.price)} <small>${esc(dayOf(o.yearAgo.readAt))}</small>` : "no reading";
  const christmas = o.seasonOnPage ? eur(o.seasonOnPage.christmasPrice) : "not stated";
  return `<tr><td><b>${esc(o.business)}</b></td>
          <td>${link(o.now.source, tourName(o))}<small>${esc(tourDetail(o))}</small></td>
          <td><span class="fl-price">${priceText(o)}</span><small>${esc(o.priceMeans.replace(", starting from", ""))}</small></td>
          <td>${christmas}</td><td>${year}</td>
          <td>${esc(o.now.seasonOnPage ?? "not stated")}</td>
          <td><small>${source(o.now.source, o.now.readAt)}</small></td></tr>`;
}

function operatorRow(doorId: string, name: string): { html: string; facts: Fact[] } | null {
  const e = engineView(doorId);
  const t = tagsFor(doorId)?.tags;
  const d = e.bookingEngineDetail;
  if (!d && !t?.minimumAge && !t?.hotelPickup) return null;
  const facts: Fact[] = [];
  const cells: string[] = [];
  if (e.bookUrl && d) {
    const how = e.bookingEngine ? `Booking system: ${e.bookingEngine}` : "Their own booking page";
    cells.push(`${link(e.bookUrl, "Their booking page")} <small>${esc(how)}. ${source(d.source, d.readAt)}</small>`);
    facts.push(fact(`${name}: how you book`, e.bookingEngine ?? "their own booking page", d.source, d.readAt));
  } else cells.push("no booking page read");
  if (t?.minimumAge) {
    cells.push(`from ${t.minimumAge.value} years <small>${source(t.minimumAge.sourceUrl, t.minimumAge.readAt)}</small>`);
    facts.push(fact(`${name}: youngest age stated`, `from ${t.minimumAge.value} years`, t.minimumAge.sourceUrl, t.minimumAge.readAt));
  } else cells.push("not stated");
  if (t?.hotelPickup) {
    cells.push(`${t.hotelPickup.value === "yes" ? "included" : "not included"} <small>${source(t.hotelPickup.sourceUrl, t.hotelPickup.readAt)}</small>`);
    facts.push(fact(`${name}: hotel pickup`, t.hotelPickup.value === "yes" ? "included" : "not included", t.hotelPickup.sourceUrl, t.hotelPickup.readAt));
  } else cells.push("not stated");
  cells.push(operatorFor(doorId) ? "yes, through the connector" : "no");
  return { html: `<tr><td><b>${esc(name)}</b></td>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`, facts };
}

// The lookups for tips read the clock (how old a tip is). "use cache" keeps the page static all the same:
// it is built with the deploy and built again at most every hour.
async function content(): Promise<SeoPage> {
  "use cache";
  cacheLife("hours");
  const all = allPriceOffers()
    .filter((o) => o.kind === "husky" && o.points.length > 0)
    .map((o) => outlookFor(o));
  // Only prices the operator's page shows now. An old reading is listed apart and never counted.
  const read = all.filter((o) => o.now.current);
  const newest = read.map((o) => o.now.readAt).sort().at(-1) ?? "";
  // A tour whose season on the page has ended is named below the table and left out of every number.
  const over = read.filter((o) => (seasonEnd(o) ?? "9999") < newest.slice(0, 10));
  const current = read.filter((o) => !over.includes(o)).sort((a, b) => a.now.price - b.now.price);
  const old = all.filter((o) => !o.now.current);
  if (current.length === 0) return { slug: SLUG, title: "", description: "", question: "", answer: "", facts: [], updated: "", body: "", related: [] };

  const operators = [...new Map(current.filter((o) => o.doorId).map((o) => [o.doorId as string, o.business])).entries()];
  const cheapest = current[0];
  const dearest = current[current.length - 1];
  const middle = current[Math.floor((current.length - 1) / 2)];
  const sameAsLastYear = current.filter((o) => o.yearAgo && o.yearAgo.price === o.now.price).length;
  const withYear = current.filter((o) => o.yearAgo).length;
  const christmas = current.filter((o) => o.seasonOnPage);

  const facts: Fact[] = current.map((o) => fact(`${o.business}: ${tourName(o)}, ${o.priceMeans}`, priceText(o), o.now.source, o.now.readAt));
  const opRows = operators.map(([id, name]) => operatorRow(id, name)).filter((r) => r !== null);
  facts.push(...opRows.flatMap((r) => r.facts));

  const tips = lookupTips({ question: "husky safari", topic: "husky", limit: 5 }).hits.map((h) => tipView(h.tip, 2)).filter((t) => t.sources.length > 0);
  const moved = current.filter((o) => o.advice && o.readings >= 4).slice(0, 4);

  const answer =
    `Between ${eur(cheapest.now.price)} and ${eur(dearest.now.price)} per adult, on ${current.length} tours from ${operators.length} operators. ` +
    `The tour in the middle of the list costs ${eur(middle.now.price)}. We read each price on the operator's own page on ${dayOf(newest)}.`;

  const body = `    <section class="fl-sec" style="border-top:0;padding-top:0" aria-label="The short answer"><div class="wrap">
      <ul class="fl-cards">
        <li class="fl-card"><h3>Cheapest</h3><p class="fl-big">${priceText(cheapest)}</p><p>${esc(cheapest.business)}: ${esc(tourName(cheapest))}. ${esc(tourDetail(cheapest))}</p><p class="fl-src">${source(cheapest.now.source, cheapest.now.readAt)}</p></li>
        <li class="fl-card"><h3>Middle of the list</h3><p class="fl-big">${priceText(middle)}</p><p>${esc(middle.business)}: ${esc(tourName(middle))}. ${esc(tourDetail(middle))}</p><p class="fl-src">${source(middle.now.source, middle.now.readAt)}</p></li>
        <li class="fl-card"><h3>Most expensive</h3><p class="fl-big">${priceText(dearest)}</p><p>${esc(dearest.business)}: ${esc(tourName(dearest))}. ${esc(tourDetail(dearest))}</p><p class="fl-src">${source(dearest.now.source, dearest.now.readAt)}</p></li>
      </ul>
    </div></section>
    <section class="fl-sec" aria-labelledby="hs-prices"><div class="wrap">
      <h2 id="hs-prices">Every price we read, cheapest first.</h2>
      <p class="fl-text">One row is one tour. The price is per adult unless the row says otherwise. "From" means the operator's page gives a lowest price and the real one depends on the date.</p>
      <div class="fl-scroll"><table class="fl-table"><thead><tr><th>Operator</th><th>Tour</th><th>Price now</th><th>Christmas and New Year</th><th>About a year ago</th><th>Season on the page</th><th>Source</th></tr></thead>
      <tbody>${current.map(priceRow).join("")}</tbody></table></div>
      ${
        withYear > 0
          ? `<p class="fl-text">We hold a reading from about a year ago for ${withYear} of these tours. ${sameAsLastYear} of them cost the same now as then.${christmas.length ? ` ${christmas.length} of the ${current.length} pages list a higher price for the Christmas and New Year weeks.` : ""}</p>`
          : ""
      }
      ${
        over.length
          ? `<p class="fl-text">Season over, so not in the table: ${over.map((o) => `${esc(o.business)} ${link(o.now.source, tourName(o))} (${eur(o.now.price)}, the page gives ${esc(o.now.seasonOnPage)})`).join(", ")}.</p>`
          : ""
      }
      ${
        old.length
          ? `<p class="fl-text">Not in the table: ${old.map((o) => `${esc(o.business)} ${link(o.now.source, tourName(o))} (last price read ${eur(o.now.price)} on ${esc(dayOf(o.now.readAt))})`).join(", ")}. The page showed no price when we last read it, so we do not know what it costs now.</p>`
          : ""
      }
    </div></section>
    ${
      moved.length
        ? `<section class="fl-sec" aria-labelledby="hs-wait"><div class="wrap">
      <h2 id="hs-wait">Does waiting make it cheaper?</h2>
      <p class="fl-text">We keep dated copies of these pages. This is what the past readings show. It is not a forecast.</p>
      <ul class="fl-list">${moved
        .map((o) => `<li><span><b>${esc(o.business)}</b>: ${esc(tourName(o))}</span><span>${o.readings} readings</span><small>${esc(o.advice)} ${source(o.source, o.now.readAt)}</small></li>`)
        .join("")}</ul>
      <p class="fl-text">${esc(current[0].limits)}</p>
    </div></section>`
        : ""
    }
    ${
      opRows.length
        ? `<section class="fl-sec" aria-labelledby="hs-book"><div class="wrap">
      <h2 id="hs-book">Where you book, and what each site says.</h2>
      <p class="fl-text">You book with the operator. FindLand takes no payment from you and holds no seats. "Not stated" means the operator's pages do not say it: ask them, or ask your assistant to.</p>
      <div class="fl-scroll"><table class="fl-table"><thead><tr><th>Operator</th><th>Book here</th><th>Age limit on their pages</th><th>Hotel pickup</th><th>Seats we can read for your date</th></tr></thead>
      <tbody>${opRows.map((r) => r.html).join("")}</tbody></table></div>
      <p class="fl-text">We do not show seats on this page: a calendar read is true for minutes, not days. With FindLand added, your assistant reads the operator's calendar for your date and party when you ask. <a href="/connect">Add FindLand to ChatGPT or Claude</a>.</p>
    </div></section>`
        : ""
    }
    ${
      tips.length
        ? `<section class="fl-sec" aria-labelledby="hs-say"><div class="wrap">
      <h2 id="hs-say">What travellers say.</h2>
      <p class="fl-text">From public blogs, guides and review pages, in our words. These are opinions, not checked facts.</p>
      <ul class="fl-list">${tips
        .map(
          (t) =>
            `<li><span>Travellers say: ${esc(t.tip)}</span><small>${[...new Map(t.sources.map((s) => [s.site, s])).values()].map((s) => `${source(s.url, s.readAt, s.site)}${s.date ? `, page dated ${esc(s.date)}` : ""}`).join(" · ")}${t.sourceCount > 1 ? ` · ${t.sourceCount} separate sites say this` : " · one site says this"}</small></li>`,
        )
        .join("")}</ul>
    </div></section>`
        : ""
    }`;

  return {
    slug: SLUG,
    title: "Husky safari in Rovaniemi: prices from the operators' pages",
    description: `What a husky safari in Rovaniemi costs: ${current.length} tours from ${operators.length} operators, ${eur(cheapest.now.price)} to ${eur(dearest.now.price)} per adult, each price with its source and the time we read it.`,
    question: "What does a husky safari in Rovaniemi cost?",
    answer,
    facts,
    updated: newest,
    body,
    related: [
      { href: "/aurora", label: "Northern lights in Rovaniemi tonight", about: "The chance night by night, best hours, cloud and moon." },
      { href: "/map", label: "Every business on the map", about: "Who you can book in Rovaniemi and how each owner is reached." },
      { href: "/connect", label: "Ask in your own assistant", about: "Add FindLand to ChatGPT or Claude in about a minute." },
    ],
    ld: [
      ldOfferList(
        "Husky safari prices in Rovaniemi",
        current.map((o) => ({ name: `${o.business}: ${tourName(o)}`, seller: o.business, price: o.now.price, currency: o.now.currency, url: o.now.source })),
      ),
    ],
  };
}

export async function GET() {
  return seoPage(await content());
}
