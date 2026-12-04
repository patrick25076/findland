// Builds data/towns/rovaniemi.prices.json: the price per adult of one product on the operator's own page,
// on every monthly copy Keenable Time Machine keeps since November 2024, plus today's page read live.
// Strict: a number counts only when the product name is on the copy and the offer's own price pattern
// matches. Everything else is dropped and counted.
// Run: node --env-file=.env.local scripts/prices/build.mjs [offerId ...]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { copiesOf, liveOf } from "./copies.mjs";
import { sleep } from "./tm.mjs";

const OUT = "data/towns/rovaniemi.prices.json";
const all = JSON.parse(readFileSync("scripts/prices/offers.json", "utf8"));
const only = process.argv.slice(2);
const offers = only.length ? all.filter((o) => only.includes(o.id)) : all;

function toNumber(raw) {
  const s = raw.replace(/\s/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  return Number(s.replace(",", "."));
}

const first = (m) => m.slice(1).find((g) => g !== undefined) ?? "";
const flat = (s) => s.replace(/\s+/g, " ");

function extract(offer, copy) {
  const text = flat(copy.text);
  const head = `${copy.title} ${text.slice(0, offer.nameWithin ?? 1500)}`.toLowerCase();
  const scope = offer.nameAnywhere ? `${copy.title} ${text}`.toLowerCase() : head;
  if (!offer.nameWords.every((w) => scope.includes(w.toLowerCase()))) return { drop: "the product name is not on this copy" };
  const m = new RegExp(offer.priceRe, "i").exec(text);
  if (!m) return { drop: "no price per adult for this product on this copy" };
  const price = toNumber(first(m));
  if (!(price >= 5 && price <= 5000)) return { drop: `price ${first(m)} is out of range` };
  const from = Math.max(0, m.index - 40);
  const startingFrom = /starting from|^from\b/i.test(m[0]) || undefined;
  const point = { price, startingFrom, evidence: text.slice(from, Math.min(text.length, m.index + m[0].length + 40)).trim().slice(0, 300) };
  if (offer.peakRe) {
    const p = new RegExp(offer.peakRe, "i").exec(text);
    if (p) {
      const peak = toNumber(first(p));
      if (peak >= 5 && peak <= 5000) {
        point.peakPrice = peak;
        point.peakEvidence = text.slice(p.index, p.index + p[0].length + 20).trim().slice(0, 300);
      }
    }
  }
  if (offer.seasonRe) {
    const s = new RegExp(offer.seasonRe, "i").exec(text);
    if (s) point.season = s[1].trim();
  }
  return { point };
}

const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { offers: [] };
const byId = new Map(prev.offers.map((o) => [o.id, o]));
const lastRead = new Map();

for (const offer of offers) {
  // At most one read every 2 seconds per site (only the live read touches the operator's site).
  const host = new URL(offer.url).host;
  const wait = 2100 - (Date.now() - (lastRead.get(host) ?? 0));
  if (wait > 0) await sleep(wait);
  let copies = [];
  let live = null;
  try {
    copies = await copiesOf(offer.url);
    live = await liveOf(offer.url);
    lastRead.set(host, Date.now());
  } catch (e) {
    console.error(`${offer.id}: ${String(e)}`);
    continue;
  }
  const points = [];
  const dropped = [];
  for (const copy of [...copies, live].filter(Boolean)) {
    const r = extract(offer, copy);
    if (r.drop) {
      dropped.push({ snapshotAt: copy.acquiredAt, live: copy.live || undefined, reason: r.drop });
      continue;
    }
    points.push({
      date: copy.acquiredAt.slice(0, 10),
      price: r.point.price,
      currency: "EUR",
      sourceUrl: offer.url,
      snapshotAt: copy.acquiredAt,
      live: copy.live || undefined,
      evidence: r.point.evidence,
      startingFrom: r.point.startingFrom,
      season: r.point.season,
      peakPrice: r.point.peakPrice,
      peakEvidence: r.point.peakEvidence,
    });
  }
  byId.set(offer.id, {
    id: offer.id,
    doorId: offer.doorId,
    website: new URL(offer.url).host.replace(/^www\./, ""),
    business: offer.business,
    product: offer.product,
    kind: offer.kind,
    sourceUrl: offer.url,
    priceMeans: offer.priceMeans ?? "per adult",
    copiesKept: copies.length,
    points,
    dropped,
  });
  console.log(`${offer.id}: ${copies.length} copies${live ? " + live" : ", live read failed"}, ${points.length} prices kept, ${dropped.length} dropped | ${points.map((p) => `${p.date.slice(0, 7)}:${p.price}${p.peakPrice ? `(${p.peakPrice})` : ""}`).join(" ")}`);
}

const list = all.map((o) => byId.get(o.id)).filter(Boolean);
const calls = existsSync("scripts/prices/calls.json") ? JSON.parse(readFileSync("scripts/prices/calls.json", "utf8")) : {};
const out = {
  town: "Rovaniemi",
  builtAt: new Date().toISOString(),
  how: "Price per adult of one named product on the operator's own page: every monthly copy kept by Keenable Time Machine since November 2024, plus the page read live on the build day. A number counts only when the product name is on the copy and the price line matches.",
  keenableCalls: calls,
  counts: {
    offers: list.length,
    offersWith4OrMore: list.filter((o) => o.points.length >= 4).length,
    pricesKept: list.reduce((n, o) => n + o.points.length, 0),
    readsDropped: list.reduce((n, o) => n + o.dropped.length, 0),
  },
  offers: list,
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.counts), JSON.stringify(calls));
