// Shows the price lines of the kept copies of pages, to write each offer's pattern by hand.
// Run: node --env-file=.env.local scripts/prices/peek.mjs "<words to filter lines>" <url> [url ...]
// PEEK=all shows every copy, the default shows the oldest and the newest.
import { copiesOf, liveOf } from "./copies.mjs";

const [filter, ...urls] = process.argv.slice(2);
const want = new RegExp(filter || "€|EUR", "i");
for (const url of urls) {
  const kept = await copiesOf(url);
  const copies = [...kept, await liveOf(url)].filter(Boolean);
  console.log(`\n#### ${url} (${kept.length} copies)`);
  const shown = process.env.PEEK === "all" ? copies : [copies[0], copies.at(-1)].filter(Boolean);
  for (const c of shown) {
    console.log(`== ${c.live ? "LIVE " : ""}${c.acquiredAt.slice(0, 10)} ${c.text.length} chars | ${c.title.slice(0, 60)}`);
    const hits = [];
    const text = c.text.replace(/\s+/g, " ");
    const re = new RegExp(want.source, "gi");
    let m;
    while ((m = re.exec(text)) && hits.length < Number(process.env.PEEK_N ?? 3)) {
      const [b, a] = [Number(process.env.PEEK_BEFORE ?? 90), Number(process.env.PEEK_AFTER ?? 130)];
      hits.push(text.slice(Math.max(0, m.index - b), m.index + a));
      re.lastIndex = m.index + a;
    }
    for (const h of hits) console.log("   | " + h);
  }
}
