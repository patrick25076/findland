import { Keenable } from "keenable";
import type { Offer } from "@/contracts/door";

const SCHEMA = {
  type: "object",
  properties: {
    business_name: { type: "string", description: "The business's own name as written on the page" },
    offers: {
      type: "array",
      description: "Services the business sells, as listed on this page. Names word for word. Empty if none",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name copied word for word from the page" },
          price: { type: "string", description: "Price exactly as written, with currency. Empty if not stated" },
        },
        required: ["name", "price"],
      },
    },
  },
  required: ["business_name", "offers"],
};

export type PageOffers = { name?: string; offers: Offer[]; favicon?: string };

/** Reads one page live (never a stored copy) and returns its offers with prices. */
export async function readOffers(url: string): Promise<PageOffers> {
  const client = new Keenable({ clientSource: "findland", timeoutMs: 30_000, maxRetries: 1 });
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  try {
    const res = await client.fetch([url.replace(/\/+$/, "")], { schema: SCHEMA, maxChars: 20_000, maxAgeHours: 0 });
    const page = res.results[0];
    if (!page || page.error || page.answerError || !page.structured) throw new Error(`could not read ${url}`);
    const list = Array.isArray(page.structured.offers) ? (page.structured.offers as Record<string, unknown>[]) : [];
    const offers: Offer[] = list
      .map((o) => ({ name: String(o?.name ?? "").trim(), price: String(o?.price ?? "").trim() }))
      .filter((o) => o.name)
      .map((o) => (o.price ? o : { name: o.name }));
    const name = typeof page.structured.business_name === "string" ? page.structured.business_name.trim() : undefined;
    console.log(`[keenable-monitor] read offers ${url} ${ms()}ms ok ${offers.length} offers`);
    return { name: name || undefined, offers, favicon: page.favicon ?? undefined };
  } catch (err) {
    console.log(`[keenable-monitor] read offers ${url} ${ms()}ms error ${(err as Error).message}`);
    throw err;
  }
}
