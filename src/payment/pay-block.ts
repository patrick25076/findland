import type { BookingRequest } from "@/contracts/booking-request";
import type { Booking } from "@/contracts/booking";
import type { Door, Offer } from "@/contracts/door";
import { HowToPaySchema, type HowToPay } from "@/contracts/how-to-pay";
import type { PayBlock } from "@/contracts/pay-block";
import { euroIn } from "@/pricing/fee";

type DoorPay = Pick<Door, "name" | "offers" | "facts" | "website" | "howToPay">;

const PER_PERSON = /per\s+(person|adult|guest|pax|head)|\/\s*(person|pers\b|pax|hlö|hlo|henkilö)|\bp\.?p\.?(?=\s|$)|per\s+hlö|henkilöltä|henkeä\s+kohden/i;
// "from €89", "89-149 €": a price that is not one amount is never multiplied.
const NOT_ONE_PRICE = /\bfrom\b|\bstarting\b|\balkaen\b|\d\s*[-–]\s*\d/i;

export const euro = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;

// "a two hour husky safari" names the same offer as "Husky safari, 2 hours".
const NUMBER_WORDS: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6" };
const ARTICLES = new Set(["a", "an", "the"]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !ARTICLES.has(w))
    .map((w) => NUMBER_WORDS[w] ?? w);
}

// "hour" and "hours", "safari" and "safaris" count as the same word. Numbers must be equal.
function same(a: string, b: string) {
  if (a === b) return true;
  if (/^\d/.test(a) || /^\d/.test(b)) return false;
  return a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a));
}

const covers = (hay: string[], needles: string[]) => needles.every((n) => hay.some((h) => same(h, n)));

/** The one priced amount in a price as written, or nothing when it is a range, "from", or more than one number. */
export function onePrice(price: string | undefined): number | undefined {
  if (!price || NOT_ONE_PRICE.test(price)) return undefined;
  const joined = price.replace(/(\d)[  ](?=\d{3}(\D|$))/g, "$1");
  if ((joined.match(/\d+(?:[.,]\d+)*/g) ?? []).length !== 1) return undefined;
  return euroIn(price);
}

/** The offers of the business that the request names. More than one means we cannot tell which was booked. */
export function offersFor(what: string, offers: Offer[]): Offer[] {
  const asked = words(what);
  if (asked.length === 0) return [];
  const norm = (s: string) => words(s).join(" ");
  const exact = offers.filter((o) => norm(o.name) === norm(what));
  if (exact.length > 0) return exact.slice(0, 1);
  return offers.filter((o) => {
    const named = words(o.name);
    return named.length > 0 && (covers(named, asked) || covers(asked, named));
  });
}

function sourceOf(door: DoorPay, offer: Offer): string | undefined {
  const fact = door.facts.find((f) => f.about === "offer" && f.value.toLowerCase().startsWith(offer.name.toLowerCase()));
  return fact?.sourceUrl ?? door.website;
}

function whatToPay(door: DoorPay, req: Pick<BookingRequest, "what" | "partySize">): PayBlock["whatToPay"] {
  const unknown = { text: "The price is not on the business's own site. The business tells the guest the amount." };
  const fits = offersFor(req.what, door.offers);
  if (fits.length === 0) return unknown;

  const priced = fits.filter((o) => o.price);
  if (priced.length === 0) return unknown;
  if (new Set(priced.map((o) => o.price)).size > 1) {
    return {
      text:
        `The site lists more than one price that fits "${req.what}": ` +
        `${priced.map((o) => `${o.name} at ${o.price}`).join("; ")}. The business confirms which one applies.`,
      sourceUrl: sourceOf(door, priced[0]),
    };
  }

  const offer = priced[0];
  const priceAsWritten = offer.price!;
  const sourceUrl = sourceOf(door, offer);
  const amount = onePrice(priceAsWritten);
  const perPerson = PER_PERSON.test(`${offer.name} ${priceAsWritten}`);
  if (amount === undefined || !perPerson) {
    return {
      text:
        `The site lists ${offer.name} at ${priceAsWritten}` +
        `${amount !== undefined ? ". It does not say that this is per person" : ""}, so no total is worked out here. The business confirms the amount.`,
      offer: offer.name,
      priceAsWritten,
      sourceUrl,
    };
  }
  const total = Math.round(amount * req.partySize * 100) / 100;
  return {
    text: `${euro(total)} in total: ${req.partySize} ${req.partySize === 1 ? "person" : "people"} x ${euro(amount)} per person for ${offer.name}. Price from the business's own site.`,
    total,
    currency: "EUR",
    pricePerPerson: amount,
    people: req.partySize,
    offer: offer.name,
    priceAsWritten,
    sourceUrl,
  };
}

/** How the guest pays this business, in one sentence. Nothing set by the owner: the business sends the details. */
export function howToPayView(door: Pick<Door, "howToPay">): PayBlock["howToPay"] {
  const h = door.howToPay;
  if (h?.kind === "on_arrival") {
    return { kind: "on_arrival", text: `Pay on arrival at the business${h.note ? `, ${h.note}` : ""}.` };
  }
  if (h?.kind === "payment_link" && h.url) {
    return {
      kind: "payment_link",
      text: `Pay on the business's own payment page: ${h.url}. Findland does not process this payment.`,
      url: h.url,
    };
  }
  return { kind: "business_sends", text: "The business will send payment details." };
}

const sourced = (door: Pick<Door, "facts">, about: string) => {
  const fact = door.facts.find((f) => f.about === about);
  return fact ? { text: fact.value, sourceUrl: fact.sourceUrl } : undefined;
};

/** Payment and cancellation sentences Keenable found on the business's own pages. */
export function payTerms(door: Pick<Door, "facts">) {
  return { paymentTerms: sourced(door, "payment"), cancellation: sourced(door, "cancellation") };
}

/** The pay block of a confirmed booking: what to pay, how to pay, and the cancellation sentence if the site has one. */
export function payBlock(door: DoorPay, req: Pick<BookingRequest, "what" | "partySize">): PayBlock {
  return {
    whatToPay: whatToPay(door, req),
    howToPay: howToPayView(door),
    ...payTerms(door),
    paidTo: `The guest pays ${door.name} directly. Findland never takes the guest's money.`,
  };
}

const CONFIRMED: Booking["status"][] = ["confirmed", "in_window", "charged"];

export function payBlockFor(door: DoorPay | null | undefined, booking: Booking): PayBlock | undefined {
  return door && CONFIRMED.includes(booking.status) ? payBlock(door, booking.request) : undefined;
}

/**
 * The owner's one field on the claim page. A link is their own payment page, other words mean "on arrival"
 * with those words as the note, and empty means the business sends its payment details itself.
 */
export function howToPayFromText(raw: string): HowToPay | undefined | "bad_link" {
  const t = raw.trim().slice(0, 300);
  if (!t) return undefined;
  if (/^https?:\/\//i.test(t) || /^[\w-]+(\.[\w-]+)+\/\S*$/.test(t)) {
    const url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    const parsed = HowToPaySchema.safeParse({ kind: "payment_link", url });
    return parsed.success && url.startsWith("https://") ? parsed.data : "bad_link";
  }
  const note = t.replace(/^(pay(ment)?\s+)?(on|at)\s+(arrival|site|the\s+business)\s*[,:.-]?\s*/i, "").replace(/\.$/, "");
  return { kind: "on_arrival", note: note ? note.slice(0, 200) : undefined };
}

export function howToPayAsText(h: HowToPay | undefined): string {
  if (h?.kind === "payment_link") return h.url ?? "";
  if (h?.kind === "on_arrival") return `on arrival${h.note ? `, ${h.note}` : ""}`;
  return "";
}
