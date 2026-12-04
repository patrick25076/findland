import { createHash, randomUUID } from "node:crypto";
import type { BookingRequest } from "@/contracts/booking-request";
import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { operatorFor } from "@/availability/operators";
import { engineView } from "@/engines/engines";
import type { FindCache } from "@/find/fast-find";
import bookingPass from "../../data/towns/rovaniemi.tours.booking.json";

// THE BOOKING PLAN. Findland does not contact a real business. A request for one is answered at once with
// what we know about booking it directly: how it takes bookings (with the sentence that says so and the page
// it was read on), its own booking page, its public phone and email, the price, and one next step.
// Nothing in a plan may say or suggest that the business was contacted.

type Sourced = { value: string; source?: string; readAt?: string; thin?: string };
type Evidence = { at: string; bookingMethod: string; evidence?: string; sourceUrl?: string; bookingUrl?: string; note?: string };

const EVIDENCE = (bookingPass as { doors: Record<string, Evidence> }).doors;
const PLAN_DAYS = 14;
const PLAN_ID = /^plan-[A-Za-z0-9-]{8,60}$/;

export const AVAILABILITY =
  "Free places on that date were not checked for this plan. If this connector lists a tool called check_availability, " +
  "call it with this doorId and the date before you send the traveller to book. If it does not, tell the traveller that the free places are not known yet.";

const METHOD_WORDS: Record<string, string> = {
  online: "on its own website",
  form: "through a form on its website",
  email: "by email",
  phone: "by phone",
  unknown: "in a way its pages do not state",
};

const NOT_A_BOOKING_PAGE = /privacy|terms|cookie|gdpr|tietosuoja|ehdot|rekisteriseloste|contact|yhteys|about|meista|blog|faq/i;

const web = (url?: string) => (url && /^https?:\/\//i.test(url) ? url : undefined);
const fact = (door: Door, about: string) => door.facts.find((f) => f.about === about);
const sourced = (value: string | undefined, f?: Fact, fallback?: string): Sourced | undefined =>
  value
    ? f
      ? { value, source: f.sourceUrl, readAt: f.readAt }
      : { value, thin: `The page this was read on was not kept. Check it on ${web(fallback) ?? "their website"}.` }
    : undefined;

function words(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
}

function howTheyBook(door: Door) {
  const pass = EVIDENCE[door.id];
  const f = fact(door, "bookingMethod");
  const method = door.bookingMethod;
  // The sentence must be about the method the profile states. The second pass wins when it agrees.
  if (pass?.evidence && pass.sourceUrl && pass.bookingMethod === method) {
    return { method, evidence: pass.evidence, source: pass.sourceUrl, readAt: pass.at };
  }
  if (f && method !== "unknown") {
    return { method, evidence: f.value.replace(/^(online|form|email|phone):\s*/i, ""), source: f.sourceUrl, readAt: f.readAt };
  }
  if (method === "unknown") return { method, thin: "Their pages do not say how they take bookings." };
  return { method, thin: "The sentence this was read from was not kept, so treat it as a hint and check their website." };
}

function bookingLink(door: Door) {
  // First choice (engine1): the exact address where a guest books, read from the booking system on their own site.
  const engine = engineView(door.id);
  if (web(engine.bookUrl) && engine.bookingEngineDetail) {
    return {
      url: engine.bookUrl!,
      what: `where a guest books on their own site${engine.bookingEngine ? ` (${engine.bookingEngine})` : ""}`,
      bookingEngine: engine.bookingEngine,
      source: engine.bookingEngineDetail.source,
      readAt: engine.bookingEngineDetail.readAt,
    };
  }
  const pass = EVIDENCE[door.id];
  if (web(pass?.bookingUrl) && pass.bookingMethod === door.bookingMethod) {
    return { url: pass.bookingUrl!, what: "their own booking page", source: pass.sourceUrl ?? pass.bookingUrl!, readAt: pass.at };
  }
  const f = fact(door, "bookingMethod");
  // The page the booking sentence was read on, unless it is a page nobody books on (privacy, terms, contact).
  if ((door.bookingMethod === "online" || door.bookingMethod === "form") && f && !NOT_A_BOOKING_PAGE.test(f.sourceUrl)) {
    return {
      url: f.sourceUrl,
      what: door.bookingMethod === "form" ? "the page with their request form" : "the page on their site where booking online is offered",
      source: f.sourceUrl,
      readAt: f.readAt,
    };
  }
  return undefined;
}

function price(door: Door, what: string) {
  const asked = words(what);
  const hit = (name: string) => words(name).filter((w) => asked.some((a) => a.startsWith(w) || w.startsWith(a))).length;
  const items = door.offers
    .filter((o) => o.price)
    .map((o) => {
      const f = door.facts.find((x) => (x.about === "offer" || x.about === "price") && x.value.toLowerCase().includes(o.name.toLowerCase()));
      return { offer: o.name, price: o.price!, source: f?.sourceUrl, readAt: f?.readAt, match: hit(o.name) };
    })
    .sort((a, b) => b.match - a.match)
    .slice(0, 5);
  const matched = items.some((i) => i.match > 0);
  if (items.length === 0) {
    return { known: false, items: [], note: "No price is in our data for this business. Do not guess one. Their own page has the price." };
  }
  return {
    known: true,
    items: items.map((i) => ({
      offer: i.offer,
      price: i.price,
      source: i.source,
      readAt: i.readAt,
      thin: i.source ? undefined : "The page this price was read on was not kept. Check it on their website.",
    })),
    note: matched
      ? "Prices as their own pages stated them when read (see readAt). The price on their page today is the one that counts."
      : "None of the priced offers we have matches what was asked, so these are their other prices. Do not guess the price of what was asked.",
  };
}

function nextStep(door: Door, req: Pick<BookingRequest, "what" | "when" | "partySize">, link?: { url: string }, phone?: Sourced, email?: Sourced) {
  const ask = `"${req.what}" for ${req.partySize} on ${req.when.slice(0, 10)}`;
  const until = "Nothing is reserved until the traveller finishes it with the business.";
  // book1 can read this operator's calendar: the assistant checks the date first and uses the page it returns.
  if (operatorFor(door.id)) {
    const args = `businessId "${door.id}", date "${req.when.slice(0, 10)}", people ${req.partySize} and offer "${req.what}"`;
    const after = link ? `If the check cannot be read, open ${link.url} and book ${ask} there.` : "If the check cannot be read, use their website.";
    return `Call check_availability with ${args}: it reads their calendar now and returns bookingUrl, the page to book on. Give the traveller that page. ${after} ${until}`;
  }
  if (link && door.bookingMethod === "form") return `Open ${link.url} and send their form for ${ask}. ${until}`;
  if (link) return `Open ${link.url} and book ${ask} there. ${until}`;
  if (door.bookingMethod === "online" && web(door.website)) {
    return `Open ${door.website}: they sell online, but we do not have the exact booking page. Find ${ask} there. ${until}`;
  }
  if (door.bookingMethod === "phone" && phone) return `Call ${door.name} on ${phone.value} and ask for ${ask}. ${until}`;
  if (email) return `Write to ${email.value} and ask for ${ask}. ${until}`;
  if (phone) return `Call ${door.name} on ${phone.value} and ask for ${ask}. ${until}`;
  if (web(door.website)) return `Start at ${door.website}: their pages do not say how to book, so look for a booking or contact page there. ${until}`;
  return `We found no booking page, phone or email for ${door.name}. Offer the traveller another business from find_businesses.`;
}

/** What a door view carries, so a card can show "Book on their site" without a request. */
export function planFor(door: Door, req?: Pick<BookingRequest, "what" | "when" | "partySize">) {
  const link = bookingLink(door);
  const phone = sourced(door.phone, fact(door, "phone"), door.website);
  const email = sourced(door.email, fact(door, "email"), door.website);
  const stated = howTheyBook(door);
  // engine1 saw a booking system on their own site: that is how a guest books, whatever the older sentence said.
  const detail = engineView(door.id).bookingEngineDetail;
  const how =
    link && "bookingEngine" in link && link.bookingEngine && detail && stated.method !== "online"
      ? {
          method: "online" as const,
          evidence: detail.evidence,
          source: detail.source,
          readAt: detail.readAt,
          alsoStated: stated.method === "unknown" ? undefined : stated,
          thin: undefined as string | undefined,
        }
      : stated;
  return {
    status: "handoff" as const,
    // Always false: Findland did not phone, write to or fill a form of this business.
    contacted: false as const,
    summary: `${door.name} takes bookings ${METHOD_WORDS[how.method] ?? METHOD_WORDS.unknown}${
      link && "bookingEngine" in link && link.bookingEngine ? `, through ${link.bookingEngine}` : ""
    }. Findland does not contact it: the traveller books directly.`,
    howTheyBook: how,
    bookingLink: link,
    // The booking system their own site uses, when engine1 saw one.
    bookingEngine: engineView(door.id).bookingEngine,
    // True when check_availability can read this business's calendar.
    liveCheck: Boolean(operatorFor(door.id)),
    phone,
    email,
    website: web(door.website),
    nextStep: req ? nextStep(door, req, link, phone, email) : undefined,
  };
}

export type BookingPlan = ReturnType<typeof makePlan>;

export function makePlan(door: Door, req: BookingRequest, now = new Date()) {
  const id = req.idempotencyKey
    ? `plan-${createHash("sha256").update(`${door.id}|${req.idempotencyKey}|${req.what}|${req.when}|${req.partySize}|${req.guestName}`).digest("hex").slice(0, 24)}`
    : `plan-${randomUUID()}`;
  const core = planFor(door, req);
  const plan = {
    // Said first by the route, so an assistant that reads only the text cannot miss it.
    notice:
      `NOT BOOKED YET. Findland has not contacted ${door.name}: no call, no message, no form. ` +
      `This is a plan for booking directly with ${door.name}. Tell the user that, then give them the next step.`,
    bookingId: id,
    doorId: door.id,
    name: door.name,
    town: door.town,
    ...core,
    nextStep: core.nextStep ?? "",
    price: price(door, req.what),
    availability: operatorFor(door.id)
      ? "Free places on that date were not checked for this plan. This business has a live check: call check_availability with this doorId as businessId and the date."
      : AVAILABILITY,
    request: { what: req.what, when: req.when, partySize: req.partySize, guestName: req.guestName },
    madeAt: now.toISOString(),
  };
  // Fields with no value are dropped, so the plan read back from the store is the same object.
  return JSON.parse(JSON.stringify(plan)) as typeof plan;
}

export const isPlanId = (id: string) => PLAN_ID.test(id);

/** Kept for two weeks so get_booking returns the same plan. A failed write is logged, the plan is still returned. */
export async function savePlan(cache: FindCache, plan: BookingPlan): Promise<void> {
  try {
    await cache.setCached(`plan:${plan.bookingId}`, JSON.stringify(plan), PLAN_DAYS * 86400);
  } catch (e) {
    console.log(`plan save error ${plan.bookingId} ${String(e)}`);
  }
}

export async function readPlan(cache: FindCache, id: string): Promise<BookingPlan | null> {
  const raw = await cache.getCached(`plan:${id}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BookingPlan;
  } catch {
    return null;
  }
}
