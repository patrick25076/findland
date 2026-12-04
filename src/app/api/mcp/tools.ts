import { z } from "zod";
import type { Booking, BookingStatus } from "@/contracts/booking";
import { BookingRequestSchema } from "@/contracts/booking-request";
import { DoorSchema, type Door, type Weekday } from "@/contracts/door";
import { lapDoorById } from "@/lapland/files";
import { isRovaniemi, laplandTown, laplandTownInText } from "@/lapland/towns";
import type { AnswerReader } from "@/contracts/answer-reader";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import type { WalletService } from "@/contracts/wallet-service";
import type { DoorBuilder } from "@/contracts/door-builder";
import { getServices, isReal } from "@/services";
import { createBookingFlow, FlowError } from "@/flow/booking-flow";
import { fastFind, type FindCache } from "@/find/fast-find";
import { HUSKY_DOOR_ID, HUSKY_KIND } from "@/demo-husky/farm";
import { huskyQuery, huskyRank, isHuskySearch } from "@/demo-husky/search";
import { huskySpokenWhat } from "@/demo-husky/spoken";
import { sharedStore } from "@/store/shared";
import { steadyFor } from "@/keenable/time-machine/steady";
import { chooseChannel, foundChannel } from "@/owner-channel/router/choose-channel";
import { FREE_BOOKINGS, freeBookingsLeft, heldReason } from "@/outreach/free-bookings";
import { isOurs } from "@/outreach/mode";
import { reachWays } from "@/outreach/reach";
import { howToPayView, payBlockFor, payTerms } from "@/payment/pay-block";
import { engineView } from "@/engines/engines";
import { isPlanId, makePlan, planFor, readPlan, savePlan } from "@/safe/plan";
import { STAGE_OFF_WHY, stageCallsOn } from "@/safe/stage-calls";
import { priceOutlook, type PriceOutlookArgs } from "@/prices/outlook";
import { filteredFind, TagFilterShape } from "@/tags/find-filter";
import { tagsView } from "@/tags/filter";
import { offersOf, offerView } from "@/tags/offers";
import { realOnly } from "@/recommend/real-only";
import { evidenceOrder, forTraveller } from "@/recommend/for-traveller";
import { CLOSE_NOTE } from "@/recommend/rotate";
import { wordsThatMatter } from "@/recommend/real-only";
import { TRAVELLER_ARG } from "@/recommend/traveller";

// The five tools, as plain functions. The MCP route and the /chat page both call these.

export type ToolServices = {
  store: Store;
  wallet: WalletService;
  channel: OwnerChannel;
  reader: AnswerReader;
  doorBuilder: DoorBuilder;
  cache?: FindCache;
};

export const defaultServices = (): ToolServices => getServices();

const flowFor = (s: ToolServices) => createBookingFlow(s);

export const FindInput = z.object({
  query: z.string().min(1).describe('What the guest needs, e.g. "husky safari" or "plumber leaking pipe"'),
  town: z.string().optional().describe("Town in Finland, e.g. Rovaniemi"),
  when: z.string().optional().describe("ISO date-time the guest wants, e.g. 2026-12-04T09:00"),
  partySize: z.number().int().positive().optional().describe("Number of people"),
  // kn1: optional filters from the tags file. A business passes only when its own pages state it.
  ...TagFilterShape,
  // rank1: who is travelling. With it the order follows the traveller and each result says why.
  ...TRAVELLER_ARG,
});

export const DoorIdInput = z.object({
  doorId: z.string().describe("Door id from find_businesses"),
});

export const RequestInput = BookingRequestSchema.extend({
  doorId: z.string().describe("Door id from find_businesses"),
  what: z.string().min(1).describe("The service, in the business's own words from the door's offers"),
  when: z.iso
    .datetime({ offset: true, local: true })
    .describe("ISO date-time in Finnish local time, e.g. 2026-12-04T09:00"),
  partySize: z.number().int().positive().describe("Number of people (1 for a home visit)"),
  guestName: z.string().min(1).describe("The guest's name, asked from the user"),
  idempotencyKey: z
    .string()
    .optional()
    .describe("Any unique string for this request. Sending the same key again returns the same booking while it is open. After it ended, the key starts a new one"),
});

export const BookingIdInput = z.object({
  bookingId: z.string().describe("Booking id from request_booking"),
});

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function helsinkiTime(when: string): { day: Weekday; hour: number; minute: number } | null {
  const local = when.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(when);
  if (local && !hasOffset) {
    const [, y, mo, d, h, mi] = local.map(Number);
    return { day: WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()], hour: h, minute: mi };
  }
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: get("weekday").toLowerCase().slice(0, 3) as Weekday, hour: Number(get("hour")), minute: Number(get("minute")) };
}

async function whyNotBookable(
  s: ToolServices,
  door: Door,
  partySize?: number,
  when?: string,
  stageOn?: boolean,
): Promise<string | null> {
  // A real business is never contacted by us: request_booking answers with a booking plan instead.
  if (!isOurs(door)) return handoffWhy(door);
  // The team's own demo businesses answer only while "stage calls" is on (src/safe/stage-calls.ts).
  if (!(stageOn ?? (await stageCallsOn(cacheOf(s))))) return STAGE_OFF_WHY;
  if (door.status === "off") return "The owner has switched this door off.";
  if (door.status === "paused") return "This business cannot take requests through us right now. Contact them directly.";
  if (door.status === "unclaimed") {
    // Not claimed: bookable while it can be reached and has free bookings left. No wallet is read.
    const choice = chooseChannel(door);
    if (choice.bookingLink) return "This business sells through its own online booking. Give the guest bookingLink. Nothing is sent and nothing is charged.";
    if (choice.way === "none") return `Cannot be reached through Findland yet: ${choice.reason}. Contact them directly.`;
    if (freeBookingsLeft(door) <= 0) return heldReason(door);
    return null;
  }
  const w = await s.wallet.balance(door.id);
  if (w.credits - w.held <= 0) return "This business cannot take requests through us right now. Contact them directly.";
  const lim = door.limits;
  if (lim && partySize && partySize > lim.maxPartySize) {
    return `The owner takes at most ${lim.maxPartySize} people per booking.`;
  }
  if (lim && when) {
    const t = helsinkiTime(when);
    if (!t) return "The time could not be read.";
    if (!lim.days.includes(t.day)) return `The owner takes bookings only on ${lim.days.join(", ")}.`;
    if (t.hour < lim.fromHour || t.hour >= lim.toHour) {
      return `The owner takes bookings only between ${lim.fromHour}:00 and ${lim.toHour}:00.`;
    }
  }
  return null;
}

const cacheOf = (s: ToolServices) => s.cache ?? sharedStore;

// Under 200 characters: the public connector cuts this field there.
function handoffWhy(door: Pick<Door, "name">): string {
  return `Findland does not contact ${door.name.slice(0, 50)} for you. Call request_booking to get a booking plan: how they take bookings, their link, phone and email.`;
}

// Optional: what two kept copies of the home page both say (Keenable Time Machine). Missing when they do not support it.
function steadyView(door: Door) {
  const s = steadyFor(door);
  if (!s) return undefined;
  const base = process.env.APP_URL ?? "https://findland.app";
  return {
    line: s.line,
    samePhone: s.phone,
    sameOffers: s.offers,
    monthsApart: s.monthsApart,
    sources: s.sources.map((x) => ({ label: x.label, url: `${base}${x.href}` })),
  };
}

// The way a request really goes. The router may choose a call, but the voice agent runs only when
// USE_REAL_VOICE is on: without it the confirm link is used, so "link" is what we say.
function reachOf(door: Door): "link" | "call" | "form" | undefined {
  // Nothing is sent to a real business, so there is no way a request reaches it.
  if (!isOurs(door)) return undefined;
  const { way } = chooseChannel(door);
  if (way === "none") return undefined;
  return way === "call" && !isReal("channel") ? "link" : way;
}

// What was found for reaching the business, plus the way a request really goes when the owner chose one
// the site does not show (a demo business reached by call has no phone number on its page).
function reachableBy(door: Door) {
  const found = reachWays(door);
  if (!isOurs(door)) return found;
  const { way } = chooseChannel(door);
  return way === "call" || way === "form" ? [way, ...found.filter((w) => w !== way)] : found;
}

function queryWords(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
}

/**
 * Does this business offer what was searched? More than half of the search words (the town left out) must
 * be in its name or its offers. "reindeer farm" is not a husky farm: one word of two is not enough.
 */
export function offersTheSearch(door: Pick<Door, "name" | "offers">, query: string, town?: string): boolean {
  const townWords = new Set(queryWords(town ?? ""));
  const all = queryWords(query);
  const q = all.some((w) => !townWords.has(w)) ? all.filter((w) => !townWords.has(w)) : all;
  if (q.length === 0) return false;
  const hay = queryWords([door.name, ...door.offers.map((o) => o.name)].join(" "));
  const same = (a: string, b: string) => a.startsWith(b) || b.startsWith(a) || (a.length > 5 && b.length > 5 && a.slice(0, 5) === b.slice(0, 5));
  const hits = q.filter((w) => hay.some((h) => same(h, w))).length;
  return hits * 2 > q.length;
}

function doorView(door: Door) {
  const plan = isOurs(door) ? undefined : planFor(door);
  return {
    doorId: door.id,
    name: door.name,
    // Optional: the kind of business in a guest's search words. Today only the husky farm has one.
    kind: door.id === HUSKY_DOOR_ID ? HUSKY_KIND : undefined,
    town: door.town,
    website: door.website,
    offers: door.offers,
    hours: door.hours,
    phone: door.phone,
    email: door.email,
    takesBookingsBy: door.bookingMethod,
    // How a request sent through us reaches the owner: link, call or form. Missing when nothing is sent.
    requestsReachBy: reachOf(door),
    // Same value under the name the connector's cards read.
    reachBy: reachOf(door),
    claimed: door.status === "claimed",
    // What was found for reaching this business: call (phone), form, email, online (its own booking system).
    reachableBy: reachableBy(door),
    // Free confirmed bookings left before the owner must claim and top up. Only while the profile is unclaimed.
    freeBookingsLeft: door.status === "unclaimed" ? freeBookingsLeft(door) : undefined,
    freeBookingsAtStart: door.status === "unclaimed" ? FREE_BOOKINGS : undefined,
    // A demo business of the Findland team, not a real company. Say so to the user.
    demoBusiness: isOurs(door) || undefined,
    // Every real business: how to book it directly. Findland contacts nobody. request_booking returns the full plan.
    bookingPlan: plan,
    // The business's own booking page when we know one: book there, we send nothing.
    bookingLink: plan ? plan.bookingLink && { url: plan.bookingLink.url, sourceUrl: plan.bookingLink.source } : foundChannel(door).bookingLink,
    limits: door.limits,
    // How the guest pays this business. Findland never takes the guest's money. Default: the business sends payment details.
    howToPay: howToPayView(door),
    // Payment and cancellation sentences from the business's own pages, word for word, each with its source.
    paymentTerms: payTerms(door).paymentTerms,
    cancellation: payTerms(door).cancellation,
    steady: steadyView(door),
    // engine1: the booking system the business's own site uses (bookingEngine) and the exact address where a
    // guest books (bookUrl), with the piece of page source it rests on. Missing when the site was not read.
    ...engineView(door.id),
    // kn1: what the business is like, each value with the sentence it rests on, its page and the time read. A missing field is unknown.
    tags: tagsView(door.id),
    facts: door.facts.map((f) => ({ about: f.about, value: f.value, source: f.sourceUrl, readAt: f.readAt })),
  };
}

const NEXT_STEP: Partial<Record<BookingStatus, string>> = {
  requested: "Waiting for the owner. Call get_booking again in about 10 seconds.",
  sent_to_owner: "The owner has the request. Call get_booking again in about 10 seconds.",
  confirmed: "Confirmed by the owner. Tell the guest.",
  in_window: "Confirmed by the owner. The guest can still cancel for a short while with cancel_booking.",
  charged: "Confirmed and final.",
  declined: "The owner said no. Offer to try another business from find_businesses.",
  counter_offer: "The owner proposed another time (ownerAnswer.otherTime). Ask the guest, then make a new request_booking.",
  cancelled: "Cancelled. Nothing more to do.",
  refused: "Refused or held (see reason). Tell the guest why and offer the business's own phone or email.",
};

// Said first in the result of every tool that returns a booking on a real business while demo mode is on.
export function demoNotice(b: Pick<Booking, "demoMode" | "status">, door?: Pick<Door, "name"> | null): string | undefined {
  if (!b.demoMode) return undefined;
  const name = door?.name ?? "the business";
  return (
    `DEMO MODE, NOT A REAL BOOKING. This request was answered by the Findland team, not by ${name}. ` +
    `Nothing was sent to ${name} and ${name} does not know about it. Tell the user this first, in plain words, ` +
    `and tell them to contact ${name} directly to really book.`
  );
}

// The same thing in under 200 characters, for the reason field: the public connector passes that field on
// for every status and cuts it at 200.
export function demoReason(b: Pick<Booking, "demoMode">, door?: Pick<Door, "name"> | null): string | undefined {
  if (!b.demoMode) return undefined;
  const name = (door?.name ?? "the business").slice(0, 40);
  return `Demo mode, not a real booking: the Findland team answered, not ${name}. Nothing was sent to ${name}. Contact them directly to book.`;
}

function bookingView(b: Booking, door?: Door | null) {
  return {
    // Present only in demo mode on a real business. Say it to the user before anything else.
    notice: demoNotice(b, door),
    bookingId: b.id,
    doorId: b.doorId,
    status: b.status,
    charged: b.status === "charged",
    // When paidBy is "free" the booking is final and no fee was taken. What the confirmed booking used: one of the business's free bookings, or credits from its wallet.
    paidBy: b.paidBy,
    // Demo mode: say this to the user. The request was answered by the Findland team, not by the business.
    demoMode: b.demoMode,
    demoNote: b.demoNote,
    // The way the request went, stored on the booking when it was sent. Missing when nothing was sent.
    channel: b.channel,
    request: b.request,
    ownerAnswer: b.ownerAnswer,
    reason: b.refusedReason ?? demoReason(b, door),
    cancelUntil: b.status === "in_window" ? b.windowEndsAt : undefined,
    // Only on a confirmed booking: what the guest pays (a total only when the price is on the business's
    // site), how, and the cancellation sentence if the site states one. Tell the guest all of it.
    pay: payBlockFor(door, b),
    nextStep: NEXT_STEP[b.status],
  };
}

export async function findBusinesses(input: z.infer<typeof FindInput>, s = defaultServices()) {
  // Husky, sled dogs and dog sledding are one kind of business: the search runs on the husky words, and
  // the businesses that run huskies lead the list, the team's demo farm first.
  const husky = isHuskySearch(input.query);
  const rank = (door: Door) => (husky ? huskyRank(door) : 0);
  // kn1: filters the caller set, plus the ones the guest's own words ask for ("free", "restaurant", "indoor").
  const tagged = filteredFind(input);
  // rank1: praise words in the question ("best", "top") say nothing about what is wanted. Left in, a business
  // whose own page calls itself the best would lead the list for everybody.
  const asked = wordsThatMatter(input.query);
  const everyone = await fastFind(
    { ...input, query: husky ? huskyQuery(asked) : asked, include: tagged.include },
    { store: s.store, doorBuilder: s.doorBuilder, cache: s.cache ?? sharedStore },
  );
  // The tag filters read tag files that exist for Rovaniemi only. A Lapland business has no tags, so a place filter
  // ("restaurant") would drop all of them: they are ranked by the words and the kind instead.
  const isLapland = (f: (typeof everyone)[number]) => Boolean(laplandTown(f.door.town));
  const keptRov = new Set(tagged.keep(everyone.filter((f) => !isLapland(f))).map((f) => f.door.id));
  // With a town asked for, only businesses in that town ("Paris" never brings back Ranua or a business in France).
  const flat = (t: string | undefined) => (t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(",")[0].trim();
  const askedTown = input.town ? flat(input.town) : "";
  const askedLap = input.town ? (laplandTown(input.town) ?? laplandTownInText(input.town))?.key : undefined;
  const inTown = (f: (typeof everyone)[number]) =>
    !askedTown || flat(f.door.town) === askedTown || (askedLap !== undefined && laplandTown(f.door.town)?.key === askedLap) || (isRovaniemi(input.town) && isRovaniemi(f.door.town));
  const kept = everyone.filter((f) => inTown(f) && (isLapland(f) ? true : keptRov.has(f.door.id)));

  // The stage switch is read once, and only when one of the team's demo businesses is in the list.
  const stageOn = kept.some((f) => isOurs(f.door)) ? await stageCallsOn(cacheOf(s)) : false;
  const stage = async () => stageOn;
  // rank1: a demo business of the team is never shown to a traveller, unless stage calls are on or it was asked for by its exact id.
  const found = realOnly(kept, (f) => f.door.id, { stageOn, asked: input.query });

  // Doors the assistant can book come first, then the best match. Between equal matches the one whose
  // kept copies show the same phone or offers months apart goes first. Position cannot be bought.
  const checked = await Promise.all(
    found.map(async (f) => ({ ...f, why: await whyNotBookable(s, f.door, input.partySize, input.when, await stage()) })),
  );
  const claimedMatch = (f: (typeof checked)[number]) =>
    // A claimed real business keeps its place although nothing is sent to it: its owner stands behind the profile.
    (f.why === null || !isOurs(f.door)) && f.door.status === "claimed" && offersTheSearch(f.door, input.query, input.town);
  const sorted = checked
    .sort(
      (a, b) =>
        rank(b.door) - rank(a.door) ||
        tagged.order(b.door.id) - tagged.order(a.door.id) ||
        Number(b.why === null) - Number(a.why === null) ||
        // Among bookable ones, a business whose owner has claimed the profile answers for itself: it goes
        // first, but only when it offers what was searched. A claimed husky farm does not lead "reindeer farm".
        Number(claimedMatch(b)) - Number(claimedMatch(a)) ||
        b.score - a.score ||
        Number(Boolean(steadyFor(b.door))) - Number(Boolean(steadyFor(a.door))),
    );
  // rank1: with a traveller the best matches (up to 12, as good a word match as the first) are ordered for that person below.
  const pool = input.traveller ? sorted.filter((f, i) => i < 12 && rank(f.door) === rank(sorted[0].door) && f.score >= sorted[0].score * 0.7) : [];
  // rank1: with no traveller the word match still decides first. Businesses that match equally well are then ordered by
  // the evidence score, and those within 2% of each other turn with the day and the caller. In stage mode the team's
  // demo business keeps its place at the front of its group.
  const sameMatch = (a: (typeof checked)[number], b: (typeof checked)[number]) =>
    rank(a.door) === rank(b.door) && tagged.order(a.door.id) === tagged.order(b.door.id) && (a.why === null) === (b.why === null) && claimedMatch(a) === claimedMatch(b) && a.score === b.score;
  const byEvidence: typeof sorted = [];
  const evidence = new Map<string, number>();
  let closeAtTop = 0;
  for (let i = 0; i < sorted.length && byEvidence.length < 5 && !input.traveller; ) {
    let j = i + 1;
    while (j < sorted.length && sameMatch(sorted[i], sorted[j])) j++;
    const group = sorted.slice(i, j);
    const ours = group.filter((f) => isOurs(f.door));
    const real = group.filter((f) => !isOurs(f.door));
    const order = evidenceOrder(real.map((f) => ({ doorId: f.door.id, name: f.door.name, website: f.door.website })));
    if (i === 0 && ours.length === 0) closeAtTop = order.closeAtTop;
    for (const [id, q] of order.quality) evidence.set(id, q);
    byEvidence.push(...ours, ...order.ids.map((id) => real.find((f) => f.door.id === id)!));
    i = j;
  }
  const top = input.traveller ? (pool.length >= 5 ? pool : sorted.slice(0, 5)) : byEvidence.slice(0, 5);

  // A door that so far lived only in the town file or a live build goes into the store,
  // so get_door, request_booking and the claim page can read it.
  await Promise.all(
    top
      .filter((f) => !f.inStore)
      .map((f) => s.store.saveDoor(f.door).catch((e: unknown) => console.log(`find saveDoor ${f.door.id} error ${String(e)}`))),
  );

  const results = top.map(({ door, why }) => ({ ...doorView(door), ...tagged.view(door.id), canBook: why === null, whyNot: why ?? undefined }));
  if (input.traveller) {
    const mine = forTraveller(results, input.traveller);
    const businesses = mine.ordered.slice(0, 5);
    return { count: businesses.length, ...(await tagged.report(businesses.length, input.town)), forTraveller: mine.forTraveller, businesses };
  }
  return {
    count: results.length,
    ...(await tagged.report(results.length, input.town)),
    // rank1: said only when the first results were equal on evidence. Read it to the user.
    closeCall: closeAtTop > 1 ? CLOSE_NOTE(closeAtTop) : undefined,
    businesses: results.map((r) => ({ ...r, evidenceScore: evidence.get(r.doorId) })),
  };
}

export async function getDoor(input: z.infer<typeof DoorIdInput>, s = defaultServices()) {
  let door = await s.store.getDoor(input.doorId);
  if (!door) {
    // A Lapland town's door that no search has put in the store yet: read it from the town file.
    const fromFile = lapDoorById(input.doorId);
    if (fromFile) {
      door = DoorSchema.parse(fromFile);
      await s.store.saveDoor(door).catch((e: unknown) => console.log(`get_door saveDoor ${door?.id} error ${String(e)}`));
    }
  }
  if (!door) return { error: `No door with id ${input.doorId}. Use find_businesses first.` };
  const why = await whyNotBookable(s, door);
  // intel1: what travellers wrote about this business on public pages. Missing when we hold nothing.
  // kn1: the tags of each single tour (price per adult, duration, minimum age, pickup, season, group size), up to 30.
  const tours = offersOf(door.id).slice(0, 30).map(offerView);
  return {
    ...doorView(door),
    tourTags: tours.length ? tours : undefined,
    canBook: why === null,
    whyNot: why ?? undefined,
    travellersSay: travellersSay(door.id, door.name),
  };
}

export async function requestBooking(input: z.infer<typeof RequestInput>, s = defaultServices()) {
  const known = await s.store.getDoor(input.doorId);
  if (known && !isOurs(known)) {
    // A real business: no call, no form, no email. The booking flow and the channels are never reached.
    const plan = makePlan(known, BookingRequestSchema.parse(input));
    const kept = input.idempotencyKey ? await readPlan(cacheOf(s), plan.bookingId).catch(() => null) : null;
    if (kept) return kept;
    await savePlan(cacheOf(s), plan);
    await s.store
      .log({ kind: "booking", doorId: known.id, bookingId: plan.bookingId, text: `handoff: booking plan given for "${plan.request.what}". Nothing was sent to ${known.name}` })
      .catch(() => {});
    return plan;
  }
  if (known && !(await stageCallsOn(cacheOf(s)))) {
    return {
      doorId: known.id,
      name: known.name,
      status: "refused" as const,
      demoBusiness: true,
      contacted: false,
      reason: `${known.name} is a demo business of the Findland team, not a real company. It answers by phone during live demos only, so nothing was sent.`,
      nextStep: "Tell the user this is a demo business. Offer a real business from find_businesses: request_booking gives a booking plan for it.",
    };
  }
  // The farm's offers are stored the way a person asks for them, so the call says "a two hour husky safari".
  const asked = input.doorId === HUSKY_DOOR_ID ? { ...input, what: huskySpokenWhat(input.what) } : input;
  const b = await flowFor(s).request(asked);
  const door = await s.store.getDoor(b.doorId).catch(() => null);
  const choice = door ? chooseChannel(door) : undefined;
  if (b.status === "requested") {
    if (choice?.bookingLink) {
      return {
        ...bookingView(b, door),
        bookingLink: choice.bookingLink,
        error: "This business already takes bookings online. Nothing was sent. Give the guest the booking link.",
      };
    }
    return { ...bookingView(b, door), error: "The owner could not be reached. Contact them directly." };
  }
  const sentBy = b.status === "sent_to_owner" && door ? (b.channel ?? reachOf(door)) : undefined;
  return { ...bookingView(b, door), sentBy };
}

async function withBooking(s: ToolServices, id: string, fn: (id: string) => Promise<Booking>) {
  try {
    const b = await fn(id);
    return bookingView(b, await s.store.getDoor(b.doorId).catch(() => null));
  } catch (e) {
    if (e instanceof FlowError) return { error: e.code === "not_found" ? `No booking with id ${id}.` : e.message };
    throw e;
  }
}

const NO_PLAN = (id: string) => ({ error: `No booking with id ${id}.` });

export async function getBooking(input: z.infer<typeof BookingIdInput>, s = defaultServices()) {
  if (isPlanId(input.bookingId)) {
    const plan = await readPlan(cacheOf(s), input.bookingId).catch(() => undefined);
    if (plan === undefined) return { error: "The plan cannot be read at the moment. Try again in a minute, or call request_booking again for a new plan." };
    return plan ?? NO_PLAN(input.bookingId);
  }
  return withBooking(s, input.bookingId, flowFor(s).get);
}

export async function cancelBooking(input: z.infer<typeof BookingIdInput>, s = defaultServices()) {
  if (isPlanId(input.bookingId)) {
    const plan = await readPlan(cacheOf(s), input.bookingId).catch(() => null);
    if (!plan) return NO_PLAN(input.bookingId);
    return {
      ...plan,
      notice: `Nothing to cancel here: Findland sent nothing to ${plan.name}. If the traveller booked with ${plan.name} directly, they cancel with ${plan.name}.`,
    };
  }
  return withBooking(s, input.bookingId, flowFor(s).cancel);
}

// book1: live availability from the operator's own booking system, read only. All of it lives in src/availability.
export { CheckInput, CheckIdInput, checkAvailability, getAvailability } from "@/availability/check";

export async function logToolCall(s: ToolServices, tool: string, args: unknown, ms: number, ok: boolean) {
  const a = args as { doorId?: string; bookingId?: string };
  console.log(`mcp ${tool} ${ms}ms ${ok ? "ok" : "error"}`);
  await s.store.log({
    kind: "tool_call",
    doorId: a?.doorId,
    bookingId: a?.bookingId,
    text: `${tool}(${JSON.stringify(args)}) ${ok ? "ok" : "error"}`,
  });
}

// aurora1: the northern lights outlook. The code lives in src/aurora, this block only passes it on.
export { AuroraInput, auroraOutlook } from "@/aurora/tool";
// price1: price history of a tour from the operator's own page, and what it says about book now or wait.
export { PriceOutlookInput } from "@/prices/outlook";
export async function priceOutlookTool(input: PriceOutlookArgs, s = defaultServices()) {
  return priceOutlook(input, (id) => s.store.getDoor(id));
}
// pay1: the Findland Pass. The code lives in src/pay, this block only passes it on.
export { PASS_ARG, PassInput, gated, passStatus, withPassCaller } from "@/pay/gate";
export { withConfirmed } from "@/pay/listing";

// atlas1: getting to Rovaniemi. The code lives in src/atlas, this block only passes it on.
export { GetThereInput, getThere } from "@/atlas/get-there";
export { ConditionsInput, localConditions } from "@/atlas/conditions";
export { PlanInput, planWeekend } from "@/atlas/plan";

// intel1: what travellers learned, from public pages. The code lives in src/intel, this block only passes it on.
export { TipsInput, localTips } from "@/intel/tips";
import { travellersSay } from "@/intel/tips";

// rank1: recommendations. The code lives in src/recommend, this block only passes it on.
export { RecommendInput, recommend } from "@/recommend/recommend";
export { withRotationCaller } from "@/recommend/caller";
export { compareForTraveller, planArgsFor } from "@/recommend/for-traveller";
export { TRAVELLER_ARG, TRAVELLER_HELP } from "@/recommend/traveller";
