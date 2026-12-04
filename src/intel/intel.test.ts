import assert from "node:assert/strict";
import { test } from "node:test";
import stored from "../../data/towns/rovaniemi.intel.json";
import { localTips, lookupTips, travellersSay, type Tip } from "./tips";

// The rules for this data, checked on the file that ships.
//   pnpm dlx tsx --test src/intel/intel.test.ts

const tips = (stored as unknown as { tips: Tip[] }).tips;
const wordCount = (s: string) => s.trim().split(/\s+/).length;

test("every tip has a source address and the time it was read", () => {
  for (const t of tips) {
    assert.ok(t.sources.length >= 1, t.id);
    for (const s of t.sources) {
      assert.match(s.url, /^https?:\/\//, t.id);
      assert.ok(!Number.isNaN(Date.parse(s.readAt)), t.id);
    }
  }
});

test("no usernames, handles or email addresses in any tip or quote", () => {
  for (const t of tips) {
    for (const text of [t.text, ...t.sources.map((s) => s.quote ?? "")]) {
      assert.doesNotMatch(text, /\bu\/\w|(^|\s)@\w{3,}|[\w.+-]+@[\w-]+\.[a-z]{2,}/i, `${t.id}: ${text}`);
    }
  }
});

test("at most one quote per page, each under 20 words", () => {
  const quoted = new Map<string, string>();
  for (const t of tips) {
    for (const s of t.sources) {
      if (!s.quote) continue;
      assert.ok(wordCount(s.quote) < 20, `${t.id}: ${s.quote}`);
      assert.ok(!quoted.has(s.url) || quoted.get(s.url) === s.quote, `two quotes from ${s.url}`);
      quoted.set(s.url, s.quote);
    }
  }
});

test("a serious claim about a business is shown only with two separate sites, as 'some travellers report'", () => {
  for (const t of tips.filter((x) => x.someTravellersReport)) {
    assert.ok(t.sourceCount >= 2, t.id);
    assert.ok(new Set(t.sources.map((s) => s.site)).size >= 2, t.id);
    assert.match(t.text, /^Some travellers report: /, t.id);
    assert.ok(t.business, t.id);
    assert.doesNotMatch(t.text, /worker|employee|rumou?r/i, t.id);
  }
});

test("tips are short and dates are not in the future", () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const t of tips) {
    assert.ok(t.text.length <= 310, t.id);
    if (t.newest) assert.ok(t.newest <= today, `${t.id} ${t.newest}`);
  }
});

test("a plain question gets 5 to 8 tips with links, fast", async () => {
  const t0 = performance.now();
  const a = await localTips({ question: "how to reach Santa Claus Village without a car" });
  assert.ok(performance.now() - t0 < 300);
  assert.ok(a.count >= 5 && a.count <= 8);
  assert.ok(a.tips.every((t) => t.sources[0]?.url && t.age));
  assert.ok(a.tips.some((t) => /bus|line 8/i.test(t.tip)));
});

test("a question we hold nothing on says so", async () => {
  const a = await localTips({ question: "best surfing beach and scuba diving" });
  assert.equal(a.thin, true);
  const b = await localTips({ question: "anything", business: "Zzyzx Plumbing of Nowhere" });
  assert.equal(b.count, 0);
  assert.equal(b.thin, true);
});

test("a business filter gives only that business, and its block has links", () => {
  const { hits, business } = lookupTips({ question: "what do travellers say", business: "Santa Claus Village" });
  assert.ok(business);
  assert.ok(hits.length > 0 && hits.every((h) => h.tip.business === business!.name || h.tip.doorId === business!.doorId));
  const block = travellersSay("no-such-door", "Santa Claus Village");
  assert.ok(block && block.sourceCount >= 2);
  assert.ok([...block.praise, ...block.warnings, ...block.tips].every((t) => t.sources[0].url));
});
