// The town level finding from data/towns/rovaniemi.prices.json: how prices moved between winters,
// only for tours with a reading in both windows. Run: node scripts/prices/finding.mjs
import { readFileSync } from "node:fs";

const file = JSON.parse(readFileSync("data/towns/rovaniemi.prices.json", "utf8"));
const built = file.builtAt.slice(0, 10);
const inWindow = (o, from, to) => o.points.filter((p) => p.date >= from && p.date <= to);
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];

function compare(label, from, to) {
  const rows = [];
  for (const o of file.offers) {
    const now = o.points.filter((p) => p.date >= "2026-11-01").at(-1);
    const then = inWindow(o, from, to).at(-1);
    if (now && then) rows.push({ id: o.id, then: then.price, thenDate: then.date, now: now.price, pct: ((now.price - then.price) / then.price) * 100 });
  }
  const up = rows.filter((r) => r.pct > 0);
  const down = rows.filter((r) => r.pct < 0);
  const mean = rows.reduce((s, r) => s + r.pct, 0) / (rows.length || 1);
  console.log(`\n${label}: ${rows.length} tours with a reading in both. Up ${up.length}, same ${rows.length - up.length - down.length}, down ${down.length}. Mean change ${mean.toFixed(1)} percent, median ${rows.length ? median(rows.map((r) => r.pct)).toFixed(1) : "-"} percent.`);
  for (const r of rows) console.log(`  ${r.id}: ${r.then} (${r.thenDate}) -> ${r.now} (${r.pct.toFixed(1)}%)`);
}

console.log(`Built ${built}. ${file.offers.length} tours tracked, ${file.offers.filter((o) => o.points.length > 0).length} with a price, ${file.offers.filter((o) => o.points.length >= 4).length} with 4 or more readings. ${file.counts.pricesKept} prices kept, ${file.counts.readsDropped} reads dropped.`);
compare("Winter 2024/25 (Nov 2024 to Mar 2025) against now", "2024-11-01", "2025-03-31");
compare("Winter 2025/26 (Nov 2025 to Mar 2026) against now", "2025-11-01", "2026-03-31");

const peaks = file.offers.map((o) => ({ id: o.id, p: o.points.filter((x) => x.peakPrice && x.date >= "2026-05-01").at(-1) })).filter((x) => x.p);
console.log(`\nChristmas price stated on the page for this winter: ${peaks.length} tours.`);
for (const { id, p } of peaks) console.log(`  ${id}: usual ${p.price}, Christmas ${p.peakPrice} (+${(((p.peakPrice - p.price) / p.price) * 100).toFixed(1)}%)`);

const everDown = file.offers.filter((o) => o.points.some((p, i) => i > 0 && p.price < o.points[i - 1].price));
const everUp = file.offers.filter((o) => o.points.some((p, i) => i > 0 && p.price > o.points[i - 1].price));
console.log(`\nAcross all readings: ${everUp.length} tours went up at least once, ${everDown.length} went down at least once: ${everDown.map((o) => o.id).join(", ")}`);
