// Run: pnpm dlx tsx --test src/ask/ask-business.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { DoorSchema } from "@/contracts/door";
import { askBusiness, quoteIsOnPage, type AskDeps, type FetchedPage } from "@/ask/ask-business";

const door = DoorSchema.parse({
  id: "door-x",
  name: "X Safaris",
  town: "Rovaniemi",
  website: "https://www.x.fi/",
  offers: [],
  phone: "+358 40 123",
  bookingMethod: "phone",
  status: "unclaimed",
  facts: [{ about: "phone", value: "+358 40 123", sourceUrl: "https://x.fi/contact", readAt: "2026-12-03T10:00:00Z" }],
});

function deps(pages: FetchedPage[] | Error): AskDeps & { cached: Map<string, string> } {
  const cached = new Map<string, string>();
  return {
    cached,
    getDoor: async (id) => (id === door.id ? door : null),
    search: async () => [{ url: "https://x.fi/faq/" }, { url: "https://x.fi/faq" }, { url: "https://other.com/x" }],
    fetchAnswers: async (urls) => {
      assert.deepEqual(urls, ["https://x.fi/faq"]);
      if (pages instanceof Error) throw pages;
      return pages;
    },
    cache: { getCached: async (k) => cached.get(k) ?? null, setCached: async (k, v) => void cached.set(k, v) },
  };
}

const PAGE = "# FAQ\n\n**Prices include return transport** from the centre of Rovaniemi.";

test("quote must be on the page", () => {
  assert.equal(quoteIsOnPage("Prices include return transport from the centre", PAGE), true);
  assert.equal(quoteIsOnPage("Hotel pickup is always free", PAGE), false);
});

test("answer with quote and source, then from the cache", async () => {
  const d = deps([
    { url: "https://x.fi/faq/", content: PAGE, structured: { stated: true, answer: "Yes", quote: "Prices include return transport from the centre of Rovaniemi." } },
  ]);
  const a = await askBusiness({ doorId: "door-x", question: "Is pickup included?" }, d);
  assert.ok(!("error" in a) && a.stated && a.sourceUrl === "https://x.fi/faq/" && !a.cached);
  const b = await askBusiness({ doorId: "door-x", question: "is pickup  included" }, d);
  assert.ok(!("error" in b) && b.cached);
});

test("an invented quote counts as not stated, with the phone and its source", async () => {
  const d = deps([{ url: "https://x.fi/faq/", content: PAGE, structured: { stated: true, answer: "Yes", quote: "Hotel pickup is always free." } }]);
  const a = await askBusiness({ doorId: "door-x", question: "Is pickup included?" }, d);
  assert.ok(!("error" in a) && !a.stated);
  assert.deepEqual(a.askThem, [{ way: "phone", value: "+358 40 123", sourceUrl: "https://x.fi/contact" }]);
});

test("missing values in their usual disguises count as not stated", async () => {
  for (const quote of ["", "null", "unknown", "NOT STATED"]) {
    const d = deps([{ url: "https://x.fi/faq/", content: PAGE, structured: { stated: true, answer: "NOT STATED", quote } }]);
    const a = await askBusiness({ doorId: "door-x", question: "Open on 24 December?" }, d);
    assert.ok(!("error" in a) && !a.stated);
  }
});

test("a failed read is an error, never 'does not say', and is not cached", async () => {
  const d = deps(new Error("HTTP 400"));
  const a = await askBusiness({ doorId: "door-x", question: "Is pickup included?" }, d);
  assert.ok("error" in a);
  assert.equal(d.cached.size, 0);
  const b = await askBusiness({ doorId: "door-x", question: "x?" }, deps([{ url: "https://x.fi/faq", content: "", error: "404" }]));
  assert.ok("error" in b);
});

test("pages Keenable could not answer for give an error, not 'does not say'", async () => {
  const d = deps([{ url: "https://x.fi/faq/", content: PAGE, structured: undefined }]);
  const a = await askBusiness({ doorId: "door-x", question: "Is pickup included?" }, d);
  assert.ok("error" in a);
  assert.equal(d.cached.size, 0);
});

test("a general page's answer comes before one tour's page", async () => {
  const tour = "Children younger than 3 years are free of charge.";
  const faq = "For children under 4 years old, contact our team before booking.";
  const d = deps([]);
  d.search = async () => [{ url: "https://x.fi/tours/cruise" }, { url: "https://x.fi/faq" }];
  d.fetchAnswers = async () => [
    { url: "https://x.fi/tours/cruise", content: tour, structured: { stated: true, answer: "Under 3 free", quote: tour } },
    { url: "https://x.fi/faq", content: faq, structured: { stated: true, answer: "Contact them", quote: faq } },
  ];
  const a = await askBusiness({ doorId: "door-x", question: "Can children under 5 come?" }, d);
  assert.ok(!("error" in a) && a.sourceUrl === "https://x.fi/faq" && a.alsoOn?.[0].sourceUrl === "https://x.fi/tours/cruise");
});
