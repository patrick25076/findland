import type { Door, FeeLevel } from "@/contracts/door";

// 1 credit = 1 euro. The fee is a fixed number of credits per confirmed booking, never a share of a booking.
export const LEVELS: Record<FeeLevel, { credits: number; label: string; typical: string }> = {
  small: { credits: 1, label: "Small", typical: "typical booking under 40 euro" },
  standard: { credits: 3, label: "Standard", typical: "typical booking 40 to 150 euro" },
  large: { credits: 6, label: "Large", typical: "typical booking over 150 euro" },
};

export const FREE_BOOKINGS = 5;
export const PACK_SIZES = [30, 75, 150] as const;
export type PackSize = (typeof PACK_SIZES)[number];

export type Fee = { level: FeeLevel; credits: number; reason: string; sourceUrl?: string; medianEuro?: number };

const NUM = String.raw`\d{1,3}(?:[  .,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const PRICE = new RegExp(String.raw`(?:€|eur(?:oa?)?)\s*(${NUM})|(${NUM})\s*(?:€|eur(?:oa?)?\b|e\b)`, "i");

// First euro amount in a price as the page wrote it: "€145 per adult", "alkaen 89,00 €", "1 290 EUR".
export function euroIn(text: string | undefined): number | undefined {
  const m = text?.match(PRICE);
  if (!m) return undefined;
  const n = (m[1] ?? m[2])
    .replace(/[  ]/g, "")
    .replace(/[.,](?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const value = Number(n);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function levelForEuro(euro: number): FeeLevel {
  if (euro < 40) return "small";
  if (euro <= 150) return "standard";
  return "large";
}

const KIND_DEFAULTS: { level: FeeLevel; kind: string; words: RegExp }[] = [
  {
    level: "standard",
    kind: "trades",
    words: /plumb|putki|lvi|electric|sähkö|sahko|car repair|autokorjaamo|locksmith|lukko|roof|remontti|repair/i,
  },
  { level: "small", kind: "saunas and salons", words: /sauna|hairdress|kampaamo|parturi|barber|haircut/i },
  { level: "large", kind: "multi-day trips", words: /expedition|multi-day|multiday/i },
];

function sourceFor(door: Door, price: string): string | undefined {
  const fact = door.facts.find((f) => f.about === "offer" && f.value.includes(price));
  return fact?.sourceUrl ?? door.website;
}

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

// The level a door gets when its owner claims: the median price of the offers found on its own pages.
export function feeFor(door: Door): Fee {
  const priced = door.offers
    .map((o) => ({ price: o.price ?? "", euro: euroIn(o.price) }))
    .filter((o): o is { price: string; euro: number } => o.euro !== undefined)
    .sort((a, b) => a.euro - b.euro);

  if (priced.length > 0) {
    const mid = priced[Math.floor((priced.length - 1) / 2)];
    const upper = priced[Math.floor(priced.length / 2)];
    const medianEuro = Math.round((mid.euro + upper.euro) / 2);
    const level = levelForEuro(medianEuro);
    const sourceUrl = sourceFor(door, mid.price);
    const around = priced.length === 1 ? "Your offer is" : "Your offers are mostly";
    return {
      level,
      credits: LEVELS[level].credits,
      medianEuro,
      sourceUrl,
      reason: `${around} around ${medianEuro} euro${sourceUrl ? `, source: ${shortUrl(sourceUrl)}` : ""}.`,
    };
  }

  const text = [door.name, ...door.offers.map((o) => o.name), ...door.facts.map((f) => f.value)].join(" ");
  const match = KIND_DEFAULTS.find((k) => k.words.test(text));
  const level = match?.level ?? "standard";
  return {
    level,
    credits: LEVELS[level].credits,
    reason: match
      ? `No prices on your pages, so we use the usual level for ${match.kind}.`
      : "No prices on your pages, so we use the standard level.",
  };
}

// The fee per confirmed booking: €3; a booking worth over €150 pays 2% of it instead, up to €8, in whole euros.
export const BASE_FEE = 3;
export function feeForValue(euro: number | undefined): number {
  if (euro === undefined || euro <= 150) return BASE_FEE;
  return Math.min(8, Math.max(BASE_FEE, Math.round(euro * 0.02)));
}

const PER_HEAD = /per (person|adult|head|guest)|\/\s*(person|hlö)|per hlö|hengeltä/i;

// What a booking is worth by the business's own listed price: the offer asked for, times the party when the price
// is per person. Undefined when no price is listed for it.
export function bookingValue(door: Pick<Door, "offers">, request: { what: string; partySize: number }): number | undefined {
  const want = request.what.trim().toLowerCase();
  const offer =
    door.offers.find((o) => o.name.trim().toLowerCase() === want) ??
    door.offers.find((o) => want.includes(o.name.trim().toLowerCase()) || o.name.trim().toLowerCase().includes(want));
  const euro = euroIn(offer?.price);
  if (!offer || euro === undefined) return undefined;
  return PER_HEAD.test(`${offer.name} ${offer.price ?? ""}`) ? euro * Math.max(1, request.partySize) : euro;
}

export function feeForBooking(door: Pick<Door, "offers">, request: { what: string; partySize: number }): number {
  return feeForValue(bookingValue(door, request));
}

// What a confirmed booking costs this door now. Doors claimed before fee levels existed stay at 1.
export function creditsFor(door: Pick<Door, "creditsPerBooking"> | null | undefined): number {
  return door?.creditsPerBooking ?? 1;
}

// What the owner sees: the fee set at claim, or the fee the door would get if claimed now.
export function shownFee(door: Door): Fee {
  if (door.status === "unclaimed") return feeFor(door);
  const credits = creditsFor(door);
  const level =
    door.feeLevel ?? (Object.keys(LEVELS) as FeeLevel[]).find((l) => LEVELS[l].credits === credits) ?? "small";
  return { level, credits, reason: door.feeReason ?? "", sourceUrl: door.feeSourceUrl };
}

export function withFee(door: Door, fee: Fee): Door {
  return {
    ...door,
    feeLevel: fee.level,
    creditsPerBooking: fee.credits,
    feeReason: fee.reason,
    feeSourceUrl: fee.sourceUrl,
  };
}

export function lowerLevel(level: FeeLevel): FeeLevel | null {
  if (level === "large") return "standard";
  if (level === "standard") return "small";
  return null;
}

// The owner asked for a lower level. Levels only ever go down after the claim.
export function lowered(door: Door): Door | null {
  const next = lowerLevel(shownFee(door).level);
  if (!next) return null;
  return withFee(door, { level: next, credits: LEVELS[next].credits, reason: "Lowered because you asked." });
}

// The one fee sentence. Claim page, owner pages, README and DEMO.md all say exactly this.
export const FEE_TEXT =
  "3 euro per confirmed booking. A booking worth over 150 euro pays 2% of it instead, up to 8 euro. " +
  "Your first 5 bookings are free. Nothing for requests, questions or bookings you decline.";

// This business's own amount, next to the sentence above.
export function feeLine(credits: number = BASE_FEE): string {
  return `Your fee: ${credits} euro per confirmed booking, 2% up to 8 euro over 150 euro.`;
}
