import { after } from "next/server";
import { z } from "zod";
import { readTown, type MapDoor } from "@/app/live/town-file";
import { km } from "@/aurora/sources";
import { auroraOutlook } from "@/aurora/tool";
import { checkAvailability, defaultDeps } from "@/availability/check";
import { allOperators } from "@/availability/operators";
import type { Availability } from "@/contracts/availability";
import { engineView } from "@/engines/engines";
import { BOARD_MAX_AGE_MS, availabilityFrom, boardDue, boardKey, partyPrice, readBoard, refreshBoard, ticketForAge, type Board } from "@/atlas/board";
import { localConditions } from "@/atlas/conditions";
import { airportBus } from "@/atlas/ground";
import { addDays, finnish, isIsoDate, weekdayOf } from "@/atlas/net";
import { firstOpen, placeHours, spansText, type HoursSource, type PlaceHours } from "@/atlas/hours";
import { WIKIVOYAGE, rovaniemiGuide, type Listing } from "@/atlas/wikivoyage";
import priceFile from "../../data/towns/rovaniemi.prices.json";

// plan_weekend: a day by day plan for Rovaniemi. The shape (days, typed items with a time, a cost and a
// note, a total) comes from lib/plan.ts of the owner's Atlas project. There a model wrote the plan. Here
// no model writes anything: every line is picked by rules from data Findland holds or reads right now,
// names its source, and says "not checked" where nothing was checked.

export const PlanInput = z.object({
  arrival: z.string().describe('When the visitor arrives in Rovaniemi: "2026-12-05" or with a time "2026-12-05T14:30" (Finnish time)'),
  departure: z.string().describe('When the visitor leaves: "2026-12-07" or "2026-12-07T11:00". At most 7 days after arrival'),
  people: z.number().int().min(1).max(12).optional().describe("How many people, children included. Default 2"),
  childAges: z.array(z.number().int().min(0).max(17)).max(8).optional().describe("Ages of the children in the group, e.g. [4]"),
  interests: z
    .array(z.string().max(40))
    .max(8)
    .optional()
    .describe('What they want, most wanted first, e.g. ["husky", "northern lights", "snowmobile", "reindeer", "santa", "sauna", "ice fishing", "snowshoe", "museum", "photography"]'),
  budget: z.enum(["low", "mid", "high"]).optional().describe("low: few paid things and the cheaper ones. mid: default. high: the dearer ones, private tours allowed"),
  hasCar: z.boolean().optional().describe("true when the visitor has a car in Rovaniemi. Default: no car, and every step that is too far to walk is flagged"),
});
export type PlanArgs = z.infer<typeof PlanInput>;

type Kind = "husky" | "reindeer" | "snowmobile" | "aurora" | "sauna" | "ice fishing" | "snowshoe" | "ice floating";
const KINDS: { kind: Kind; title: RegExp; asked: RegExp }[] = [
  { kind: "husky", title: /husk|sled ?dog|mushing/i, asked: /husk|dog|mush/i },
  { kind: "reindeer", title: /reindeer/i, asked: /reindeer/i },
  { kind: "snowmobile", title: /snowmobil/i, asked: /snowmobil|snow mobil|skidoo/i },
  { kind: "aurora", title: /aurora|northern light/i, asked: /aurora|northern|lights/i },
  { kind: "sauna", title: /sauna/i, asked: /sauna/i },
  { kind: "ice fishing", title: /ice ?fishing/i, asked: /fish/i },
  { kind: "snowshoe", title: /snowshoe/i, asked: /snowshoe|hik|walk/i },
  { kind: "ice floating", title: /ice floating|arctic floating|floating/i, asked: /float/i },
];
const SUMMER = /summer|autumn|midnight sun|canoe|kayak|\bsup\b|berr|mushroom|fatbike|quad|on wheels|cart ride|\bkart\b/i;
const WINTER_ONLY = /snowmobil|snowshoe|ice |sleigh|winter|frozen/i;
const NOT_A_TOUR = /rental|clothing|gift ?card|transfer|workshop|photoshoot|wedding|proposal|elope|shuttle|deposit|\btest(ing)?\b|\bdemo\b/i;
const PRIVATE = /private|vip|exclusive|charter|luxury/i;
const FOR_FAMILIES = /family|kid|child|mini|short/i;

type Candidate = {
  kind: Kind;
  doorId: string;
  /** The tour's number in the operator's booking system, when we can read its calendar. */
  productId?: number;
  system?: "bokun" | "fareharbor";
  business: string;
  title: string;
  priceEur: number | null;
  priceBasis: string;
  durationMinutes: number | null;
  live: boolean;
  sourceUrl: string;
  readAt?: string;
};

function minutesOf(text: string | null | undefined): number | null {
  if (!text) return null;
  const h = text.match(/(\d+(?:\.\d+)?)\s*h/i);
  const m = text.match(/(\d+)\s*min/i);
  const total = (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  return total > 0 ? Math.round(total) : null;
}

const kindsOf = (title: string) => KINDS.filter((k) => k.title.test(title)).map((k) => k.kind);

type PriceOffer = { doorId?: string; business: string; product: string; kind: string; sourceUrl: string; points: { date: string; price: number; sourceUrl?: string }[] };
const PRICE_KIND: Record<string, Kind> = { husky: "husky", "northern lights": "aurora", reindeer: "reindeer", snowmobile: "snowmobile", "ice fishing": "ice fishing" };

/** Everything bookable we hold, one row per tour. Tours that mix two kinds are left out so a pick is what was asked. */
export function catalogue(today: string): Candidate[] {
  const out: Candidate[] = [];
  const liveDoors = new Set<string>();
  for (const op of allOperators()) {
    for (const p of op.products) {
      const kinds = kindsOf(p.title);
      if (kinds.length !== 1 || NOT_A_TOUR.test(p.title)) continue;
      liveDoors.add(`${op.doorId}|${kinds[0]}`);
      out.push({
        kind: kinds[0],
        doorId: op.doorId,
        productId: p.id,
        system: op.system,
        business: op.name,
        title: p.title.replace(/\s+/g, " ").trim(),
        priceEur: p.fromPrice,
        priceBasis: "the lowest price in the operator's own booking system",
        durationMinutes: minutesOf(p.duration),
        live: true,
        sourceUrl: op.channelSeenOn,
        readAt: (op as { readAt?: string }).readAt,
      });
    }
  }
  const oldest = addDays(today, -60);
  for (const o of (priceFile as { offers: PriceOffer[] }).offers) {
    const kind = PRICE_KIND[o.kind];
    const last = o.points.at(-1);
    if (!kind || !o.doorId || !last || last.date < oldest || liveDoors.has(`${o.doorId}|${kind}`) || NOT_A_TOUR.test(o.product)) continue;
    out.push({
      kind,
      doorId: o.doorId,
      business: o.business,
      title: o.product,
      priceEur: last.price,
      priceBasis: "the price per adult printed on the operator's own page",
      durationMinutes: minutesOf(o.product),
      live: false,
      sourceUrl: last.sourceUrl ?? o.sourceUrl,
      readAt: `${last.date}T00:00:00Z`,
    });
  }
  return out;
}

type Budget = "low" | "mid" | "high";
const SHARE: Record<Budget, number> = { low: 0.15, mid: 0.5, high: 0.85 };

/** The tours of one kind that fit this group, cheapest first. */
export function shortlist(all: Candidate[], kind: Kind, o: { budget: Budget; winter: boolean; smallChild: boolean; photo: boolean }): Candidate[] {
  const fits = all.filter(
    (c) =>
      c.kind === kind &&
      (o.winter ? !SUMMER.test(c.title) : !WINTER_ONLY.test(c.title)) &&
      (o.budget === "high" || !PRIVATE.test(c.title)) &&
      (c.durationMinutes === null || c.durationMinutes <= 360) &&
      (c.priceEur === null || o.budget === "high" || c.priceEur <= 600),
  );
  const withPrice = fits.filter((c) => c.priceEur !== null).sort((a, b) => a.priceEur! - b.priceEur!);
  // A price far under the middle of its kind is usually a deposit or an add-on, not the tour: left out.
  const middle = withPrice[Math.floor(withPrice.length / 2)]?.priceEur ?? 0;
  const priced = withPrice.filter((c) => c.priceEur! >= middle * 0.4);
  let list = (priced.length > 0 ? priced : fits).sort((a, b) => (a.priceEur ?? 0) - (b.priceEur ?? 0) || Number(b.live) - Number(a.live));
  const prefer = (re: RegExp) => {
    const liked = list.filter((c) => re.test(c.title));
    if (liked.length >= 2) list = liked;
  };
  if (o.smallChild) prefer(FOR_FAMILIES);
  if (o.photo && kind === "aurora") prefer(/photograph[yi]|photo tour|camera/i);
  return list;
}

const nearTarget = (list: Candidate[], budget: Budget) => {
  const target = Math.round((list.length - 1) * SHARE[budget]);
  return list.map((_, i) => i).sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
};

const BOARD_PER_PICK = 3;
/**
 * The tours whose calendars are read ahead of time: for each kind of tour, each budget and each kind of group,
 * the few tours a plan would pick first, from different operators. Only booking systems that give a whole
 * month in one read.
 */
export function boardWanted(today: string): { doorId: string; productId: number; title: string }[] {
  const all = catalogue(today);
  const month = Number(today.slice(5, 7));
  const winter = month >= 11 || month <= 4;
  const out = new Map<string, { doorId: string; productId: number; title: string }>();
  for (const { kind } of KINDS) {
    const groups = [
      { smallChild: false, photo: false },
      ...(kind === "snowmobile" ? [] : [{ smallChild: true, photo: false }]),
      ...(kind === "aurora" ? [{ smallChild: false, photo: true }] : []),
    ];
    for (const group of groups) {
      for (const budget of ["low", "mid", "high"] as Budget[]) {
        const list = shortlist(all, kind, { budget, winter, ...group });
        const seen = new Set<string>();
        for (const i of nearTarget(list, budget)) {
          const c = list[i];
          if (c.system !== "bokun" || c.productId === undefined || seen.has(c.doorId)) continue;
          seen.add(c.doorId);
          out.set(`${c.doorId}:${c.productId}`, { doorId: c.doorId, productId: c.productId, title: c.title });
          if (seen.size >= BOARD_PER_PICK) break;
        }
      }
    }
  }
  return [...out.values()];
}

/** The pick for a budget: low is near the cheap end, mid the middle, high near the dear end. An operator is used once if possible. */
export function pick(list: Candidate[], budget: Budget, used: Set<string>): { chosen: Candidate; cheaper?: Candidate; dearer?: Candidate } | null {
  if (list.length === 0) return null;
  // Tours we can check live go first when the price is the same class: half of the list around the target.
  const target = Math.round((list.length - 1) * SHARE[budget]);
  const order = list.map((_, i) => i).sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
  const near = order.slice(0, Math.max(3, Math.ceil(list.length / 4)));
  const at = near.find((i) => list[i].live && !used.has(list[i].doorId)) ?? near.find((i) => !used.has(list[i].doorId)) ?? target;
  const chosen = list[at];
  const other = (c: Candidate) => c.doorId !== chosen.doorId && c.priceEur !== null && c.priceEur !== chosen.priceEur;
  return { chosen, cheaper: list.slice(0, at).reverse().find(other), dearer: list.slice(at + 1).find(other) };
}

type Part = "morning" | "afternoon" | "evening" | "night";
const PART: Record<Part, { from: string; to: string; order: number }> = {
  morning: { from: "09:00", to: "12:00", order: 0 },
  afternoon: { from: "13:00", to: "17:00", order: 1 },
  evening: { from: "17:30", to: "20:00", order: 2 },
  night: { from: "20:00", to: "24:00", order: 3 },
};

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const minutesAt = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

function parseWhen(s: string): { date: string; time?: string } | null {
  const m = s.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  return m && isIsoDate(m[1]) ? { date: m[1], time: m[2] } : null;
}

/** Which parts of each day the visitor is in town for. */
export function tripDays(arr: { date: string; time?: string }, dep: { date: string; time?: string }) {
  const days: { date: string; parts: Part[]; lunch: boolean; dinner: boolean; sleeps: boolean }[] = [];
  for (let date = arr.date; date <= dep.date; date = addDays(date, 1)) {
    const from = date === arr.date ? minutesAt(arr.time ?? "11:30") + 90 : 0;
    const until = date === dep.date ? minutesAt(dep.time ?? "15:00") - 120 : 24 * 60;
    const sleeps = date < dep.date;
    const parts = (Object.keys(PART) as Part[]).filter((p) => {
      if (p === "night") return sleeps && from <= 21 * 60;
      if (p === "evening") return from <= 18 * 60 && until >= minutesAt(PART.evening.to);
      return from <= minutesAt(PART[p].from) + 30 && until >= minutesAt(PART[p].to);
    });
    days.push({
      date,
      parts,
      lunch: from <= 12 * 60 + 30 && until >= 13 * 60 + 30,
      dinner: from <= 19 * 60 + 30 && until >= 19 * 60 + 30,
      sleeps,
    });
  }
  return days;
}

type Line = {
  part: Part | "meal";
  time?: string;
  type: "activity" | "sight" | "northern lights" | "food";
  what: string;
  with?: string;
  doorId?: string;
  why: string;
  durationMinutes?: number;
  pricePerPersonEur?: number;
  priceTotalEur?: number;
  priceBasis?: string;
  /** The tickets the total is made of, when the operator's booking system states a price for each. */
  tickets?: { ticket: string; count: number; eachEur: number }[];
  availability: { status: "free" | "full" | "not checked"; line: string; freeTimes?: string[]; readAt?: string };
  /** For sights and places to eat: what our sources say about the hours on that day. */
  opening?: { status: "open" | "open, times not stated" | "hours not checked"; line: string; sources: HoursSource[] };
  /** Where the line is, when our data has a point for it. */
  where?: { lat: number; lng: number; basis: string };
  /** The way here from the line before (or from the town centre): an estimate from the straight line, not a route. */
  travel?: { from: string; straightLineKm: number; estimatedKm: number; onFootMinutes?: number; byCarMinutes: number; needsCarOrRide: boolean; line: string };
  bookingUrl?: string;
  bookingUrlOpens?: string;
  notes: string[];
  alternatives?: { what: string; with: string; doorId: string; pricePerPersonEur: number | null; sourceUrl: string }[];
  source: string;
  sourceUrl?: string;
  readAt?: string;
};

export type PlanDeps = {
  now: () => number;
  check: (input: { businessId: string; date: string; people: number; offer: string }) => Promise<Availability>;
  aurora: (nights: number) => ReturnType<typeof auroraOutlook>;
  /** Keeps work going after the answer was sent. */
  later: (work: () => Promise<unknown>) => void;
  /** The calendars read ahead of time. Null when there are none yet. */
  board: () => Promise<Board | null>;
  /** Starts a read of the calendars that are due. One runs at a time, whoever asks. */
  refresh: (today: string) => Promise<unknown>;
  conditions: typeof localConditions;
  guide: typeof rovaniemiGuide;
  town: () => Promise<{ doors: MapDoor[]; centre: [number, number] | null }>;
};

// Operators on the same booking system are read one after the other, 2 seconds apart, so a plan waits for
// a few checks only. What is not read in time says "not checked".
const CHECK_MS = 6500;
const MAX_CHECKS = 6;

const defaults = (): PlanDeps => ({
  now: () => Date.now(),
  // No browser is started from a plan: only the quick read of the operator's booking system.
  check: (input) => checkAvailability(input, { ...defaultDeps(), startBrowser: undefined }),
  aurora: (nights) => auroraOutlook({ nights }, { places: async () => ({ status: "none" as const, line: "Not read for the plan." }) }),
  later: (work) => {
    try {
      after(work);
    } catch {
      // Outside a request (a script or a test) the work simply goes on.
      void work().catch(() => {});
    }
  },
  board: () => readBoard(),
  refresh: (today) => refreshBoard(boardWanted(today), { budgetMs: 50_000 }),
  conditions: localConditions,
  guide: rovaniemiGuide,
  town: () => readTown("rovaniemi"),
});

// Travel between two lines is an estimate, and the answer says so: the straight line times 1.4 for the
// roads, 4.5 km/h on foot on winter paths, 35 km/h by car plus 5 minutes to park and walk in.
export const TRAVEL = { roadFactor: 1.4, walkKmh: 4.5, carKmh: 35, carExtraMinutes: 5, walkMaxKm: 2.5, farKm: 12 };
export function travelEstimate(straightKm: number) {
  const estimatedKm = Math.round(straightKm * TRAVEL.roadFactor * 10) / 10;
  return {
    straightLineKm: Math.round(straightKm * 10) / 10,
    estimatedKm,
    onFootMinutes: estimatedKm <= TRAVEL.walkMaxKm ? Math.max(1, Math.round((estimatedKm / TRAVEL.walkKmh) * 60)) : undefined,
    byCarMinutes: Math.round((estimatedKm / TRAVEL.carKmh) * 60) + TRAVEL.carExtraMinutes,
  };
}

const CHANCE_RANK = ["unknown", "none", "very low", "low", "fair", "good", "very good"];
const plainName = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const CENTRE = { lat: 66.5039, lng: 25.7294 };

// Read-only. A day by day plan built only from facts Findland holds or reads now.
export async function planWeekend(input: PlanArgs, deps: Partial<PlanDeps> = {}) {
  const d = { ...defaults(), ...deps };
  const startedMs = Date.now();
  const nowMs = d.now();
  const today = finnish(nowMs).date;
  const arr = parseWhen(input.arrival);
  const dep = parseWhen(input.departure);
  if (!arr || !dep) return { error: 'arrival and departure must look like "2026-12-05" or "2026-12-05T14:30".' };
  if (arr.date < today) return { error: `${arr.date} is in the past. Today is ${today} in Finland.` };
  if (dep.date < arr.date || (dep.date === arr.date && (dep.time ?? "23:59") <= (arr.time ?? "00:00"))) return { error: "departure must be after arrival." };
  if (dep.date > addDays(arr.date, 7)) return { error: "This tool plans up to 7 days. Give a shorter stay." };

  const people = input.people ?? 2;
  const budget: Budget = input.budget ?? "mid";
  const kids = input.childAges ?? [];
  const smallChild = kids.some((a) => a < 7);
  const words = (input.interests ?? []).map((w) => w.toLowerCase());
  const photo = words.some((w) => /photo|camera/.test(w));
  const wantsSanta = words.some((w) => /santa|christmas/.test(w)) || (words.length === 0 && kids.length > 0);
  const wantsMuseum = words.some((w) => /museum|culture|art|science/.test(w));
  const asked: Kind[] = [];
  for (const w of words) for (const k of KINDS) if (k.asked.test(w) && !asked.includes(k.kind)) asked.push(k.kind);
  if (photo && !asked.includes("aurora")) asked.push("aurora");
  const month = Number(arr.date.slice(5, 7));
  const winter = month >= 11 || month <= 4;
  const auroraSeason = month >= 9 || month <= 3;

  const days = tripDays(arr, dep);
  const nightDates = days.filter((x) => x.parts.includes("night")).map((x) => x.date);
  const nightsAhead = nightDates.length > 0 ? Math.round((Date.parse(nightDates.at(-1)!) - Date.parse(today)) / 86_400_000) + 1 : 0;
  const daysAhead = Math.round((Date.parse(arr.date) - Date.parse(today)) / 86_400_000);

  const took: Record<string, number> = {};
  const timed = <T,>(name: string, work: Promise<T>): Promise<T> => {
    const t = Date.now();
    return work.finally(() => void (took[name] = Date.now() - t));
  };
  const [outlook, weather, guide, town, bus, boardRead] = await Promise.all([
    nightsAhead >= 1 && nightsAhead <= 7 ? timed("northern lights outlook", d.aurora(nightsAhead).catch(() => null)) : null,
    daysAhead <= 9 ? timed("weather", d.conditions({ date: arr.date, days: Math.min(9, days.length) }).catch(() => null)) : null,
    timed("guide", d.guide().catch(() => null)),
    timed("town", d.town().catch(() => ({ doors: [] as MapDoor[], centre: null }))),
    timed("airport bus", airportBus().catch(() => null)),
    timed("tour calendars", d.board().catch(() => null)),
  ]);
  const factsMs = Date.now() - startedMs;
  const doorOf = new Map(town.doors.map((x) => [x.id, x]));
  const auroraNights = outlook && !("error" in outlook) ? outlook.nights : [];
  const nightOf = (date: string) => auroraNights.find((n) => n.night === date);

  // 1. Which paid things go where.
  const all = catalogue(today);
  const pickOpts = { budget, winter, smallChild, photo };
  const used = new Set<string>();
  const dayKinds: Kind[] = asked.filter((k) => k !== "aurora" && k !== "sauna");
  const fill: Kind[] = budget === "low" ? [] : (["husky", "reindeer", "snowmobile"] as Kind[]).filter((k) => !dayKinds.includes(k) && !(smallChild && k === "snowmobile"));
  const perDay = budget === "low" ? 1 : 2;
  type Slot = { date: string; part: Part; kind?: Kind; why: string };
  const slots: Slot[] = days.flatMap((day) => day.parts.filter((p) => p === "morning" || p === "afternoon").map((part) => ({ date: day.date, part, why: "" })));
  const queue: { kind: Kind; why: string; asked: boolean }[] = [
    ...dayKinds.map((kind) => ({ kind, asked: true, why: `You asked for ${kind}.` })),
    ...(words.length === 0 ? fill.map((kind) => ({ kind, asked: false, why: `You named no interests, so a ${kind} tour fills this half day. Swap it freely.` })) : []),
  ];
  const paidOn = new Map<string, number>();
  // The asked things spread over the days first, then a second one per day when the budget allows.
  for (let round = 1; round <= perDay && queue.length > 0; round++) {
    for (const s of slots) {
      if (queue.length === 0) break;
      if (s.kind || (paidOn.get(s.date) ?? 0) >= round) continue;
      const next = queue.shift()!;
      s.kind = next.kind;
      s.why = next.why;
      paidOn.set(s.date, (paidOn.get(s.date) ?? 0) + 1);
    }
  }
  const unplaced = queue.filter((q) => q.asked).map((q) => q.kind);

  const wantAurora = auroraSeason && nightDates.length > 0 && (asked.includes("aurora") || words.length === 0);
  // Ready on the first day: 90 minutes after arrival. A tour is not put on a night that starts before that.
  const readyAt = clock(Math.min(23 * 60 + 59, minutesAt(arr.time ?? "11:30") + 90));
  const cloudOf = (date: string) => nightOf(date)?.numbers?.cloudPercent ?? 100;
  const ranked = [...nightDates].sort(
    (a, b) => CHANCE_RANK.indexOf(nightOf(b)?.chance ?? "unknown") - CHANCE_RANK.indexOf(nightOf(a)?.chance ?? "unknown") || cloudOf(a) - cloudOf(b) || a.localeCompare(b),
  );
  const tourNight = wantAurora && (budget !== "low" || asked.includes("aurora")) ? (ranked.find((n) => n !== arr.date || readyAt <= "19:00") ?? ranked[0]) : undefined;
  const saunaDay = asked.includes("sauna") ? days.find((x) => x.parts.includes("evening") && x.date !== tourNight)?.date ?? days.find((x) => x.parts.includes("evening"))?.date : undefined;

  // The calendars read ahead of time. With them a pick is a tour that has room, and no line waits for a read.
  const usableBoard = boardRead && Object.values(boardRead.tours).some((t) => !t.failed && nowMs - Date.parse(t.readAt) < BOARD_MAX_AGE_MS) ? boardRead : null;
  const boardTour = (c: Candidate) => {
    const t = c.productId !== undefined ? usableBoard?.tours[boardKey(c.doorId, c.productId)] : undefined;
    return t && !t.failed && nowMs - Date.parse(t.readAt) < BOARD_MAX_AGE_MS ? t : undefined;
  };
  const onBoard = (c: Candidate, date: string): Availability | null => {
    const t = boardTour(c);
    return t ? availabilityFrom(t, date, people) : null;
  };
  /** True when the operator's booking page sells a ticket for every child in the group. */
  const takesKids = (c: Candidate) => {
    const t = boardTour(c);
    return Boolean(t) && kids.every((age) => ticketForAge(t!, age) !== undefined);
  };
  if (boardDue(boardRead, boardWanted(today), nowMs) > 0) d.later(() => d.refresh(today));
  const partOfTime = (t: string): Part => (t < "12:30" ? "morning" : t < "17:00" ? "afternoon" : t < "19:30" ? "evening" : "night");
  /** The free start times the visitor can make on that day. */
  const usableTimes = (a: Availability | null, date: string) => {
    if (a?.status !== "done") return [];
    const today0 = date === today ? clock(Math.min(23 * 60 + 59, minutesAt(finnish(nowMs).time) + 60)) : "00:00";
    const ready0 = date === arr.date ? readyAt : "00:00";
    const leave = date === dep.date ? clock(Math.max(0, minutesAt(dep.time ?? "15:00") - 120)) : "24:00";
    return a.times.filter((t) => t.free && /^\d\d:\d\d$/.test(t.time) && t.time > today0 && t.time >= ready0 && t.time < leave).map((t) => t.time);
  };
  const taken = new Map<string, [number, number][]>();
  const clash = (date: string, time: string, minutes: number) => (taken.get(date) ?? []).some(([from, to]) => minutesAt(time) < to + 30 && minutesAt(time) + minutes + 30 > from);

  type Want = { date: string; part: Part; kind: Kind; why: string; choice: NonNullable<ReturnType<typeof pick>>; list: Candidate[]; time?: string; moved?: string; boardA?: Availability | null };
  const wants: Want[] = [];
  const noOffer: string[] = [];
  /** From the board: the tour nearest the budget that has room on one of these days, in the wanted part of the day if possible. */
  const lengthOf = (c: Candidate) => c.durationMinutes ?? minutesOf(boardTour(c)?.duration) ?? 150;
  const roomOnBoard = (list: Candidate[], dates: { date: string; part: Part }[], evenIfItOverlaps = false) => {
    const order = nearTarget(list, budget).map((i) => list[i]);
    const fresh = [...order.filter((c) => !used.has(c.doorId)), ...order.filter((c) => used.has(c.doorId))];
    // With children, the tours that sell a ticket for each child's age go first.
    const byOperator = kids.length > 0 ? [...fresh.filter(takesKids), ...fresh.filter((c) => !takesKids(c))] : fresh;
    for (const { date, part } of dates) {
      let other: { c: Candidate; a: Availability; time: string } | undefined;
      for (const c of byOperator) {
        const a = onBoard(c, date);
        if (!a?.available) continue;
        const minutes = lengthOf(c);
        const times = usableTimes(a, date).filter((t) => evenIfItOverlaps || !clash(date, t, minutes));
        const inPart = times.find((t) => partOfTime(t) === part);
        if (inPart) return { c, a, time: inPart, date, part };
        other ??= times[0] ? { c, a, time: times[0] } : undefined;
      }
      if (other) return { ...other, date, part: partOfTime(other.time) };
    }
    return null;
  };
  const want = (date: string, part: Part, kind: Kind, why: string) => {
    const list = shortlist(all, kind, pickOpts);
    // When the pick is full, the other tries may come from the whole kind, not only the family or photo picks.
    const wide = shortlist(all, kind, { ...pickOpts, smallChild: false, photo: false });
    const full = [...list, ...wide.filter((x) => !list.includes(x))];
    if (usableBoard) {
      // Other days of the stay are tried when the wanted day has no room.
      const others = part === "night" ? nightDates.filter((n) => n !== date).map((n) => ({ date: n, part })) : days.filter((x) => x.date !== date).flatMap((x) => x.parts.filter((p) => p === "morning" || p === "afternoon").slice(0, 1).map((p) => ({ date: x.date, part: p })));
      // Last: a start time that overlaps another line of that day. The line then says so and gives the other times.
      const hit = roomOnBoard(list, [{ date, part }]) ?? roomOnBoard(full, [{ date, part }]) ?? roomOnBoard(full, others) ?? roomOnBoard(full, [{ date, part }], true);
      if (hit) {
        used.add(hit.c.doorId);
        const at = list.indexOf(hit.c);
        const from = at >= 0 ? list : full;
        const i = from.indexOf(hit.c);
        const differs = (c: Candidate) => c.doorId !== hit.c.doorId && c.priceEur !== null && c.priceEur !== hit.c.priceEur;
        taken.set(hit.date, [...(taken.get(hit.date) ?? []), [minutesAt(hit.time), minutesAt(hit.time) + lengthOf(hit.c)]]);
        wants.push({
          date: hit.date,
          part: hit.part,
          kind,
          why,
          choice: { chosen: hit.c, cheaper: from.slice(0, i).reverse().find(differs), dearer: from.slice(i + 1).find(differs) },
          list: full,
          time: hit.time,
          moved: hit.date !== date ? `Moved from ${date}: no ${kind} tour we read has room that day, and this one has room on ${hit.date}.` : undefined,
          boardA: hit.a,
        });
        return;
      }
    }
    const choice = pick(list, budget, used);
    if (!choice) return void noOffer.push(kind);
    used.add(choice.chosen.doorId);
    wants.push({ date, part, kind, why, choice, list: full, boardA: usableBoard ? onBoard(choice.chosen, date) : undefined });
  };
  for (const s of slots) if (s.kind) want(s.date, s.part, s.kind, s.why);
  if (tourNight) {
    const n = nightOf(tourNight);
    want(tourNight, "night", "aurora", n ? `The best night of your stay for northern lights by the outlook: ${n.chanceLine}` : "A northern lights tour on your first night. The outlook does not reach this night yet.");
  }
  if (saunaDay) want(saunaDay, "evening", "sauna", "You asked for sauna.");

  // 2. Availability. With the board nothing is read now. Without it (the store is empty), a few live reads.
  let checksLeft = MAX_CHECKS;
  const deadline = Date.now() + CHECK_MS;
  let line: Promise<unknown> = Promise.resolve();
  const readAvail = async (c: Candidate, date: string): Promise<Availability | null> => {
    const left = deadline - Date.now();
    if (!c.live || checksLeft <= 0 || left < 1500) return null;
    checksLeft--;
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), left));
    // One after the other, in the order asked: the booking systems allow one read every 2 seconds, so reads
    // side by side would all finish late. This way the first lines are read in time.
    const read = line.then(() => d.check({ businessId: c.doorId, date, people, offer: c.title }).catch(() => null));
    line = read;
    d.later(() => read);
    return Promise.race([read, timeout]);
  };
  const checked = await Promise.all(
    wants.map(async (w) => {
      let c = w.choice.chosen;
      if (usableBoard) return { ...w, c, a: w.boardA ?? null };
      let a = await readAvail(c, w.date);
      // Full on that day: up to four more tries with tours of the same kind from other operators, nearest in price
      // first. A read that is already kept costs no time, so a repeated call gets further down the list.
      const tried = new Set([c.doorId]);
      const first = c;
      const byPrice = [...w.list].sort((x, y) => Math.abs((x.priceEur ?? 0) - (first.priceEur ?? 0)) - Math.abs((y.priceEur ?? 0) - (first.priceEur ?? 0)));
      for (let i = 0; i < 4 && a?.status === "done" && a.available === false; i++) {
        const next = byPrice.find((x) => x.live && !tried.has(x.doorId) && !used.has(x.doorId));
        if (!next) break;
        tried.add(next.doorId);
        const other = await readAvail(next, w.date);
        if (other?.status === "done" && other.available) {
          used.add(next.doorId);
          c = next;
          a = other;
        }
      }
      let date = w.date;
      let part = w.part;
      let moved: string | undefined;
      if (a?.status === "done" && a.available === false && w.part !== "night") {
        const other = days.find((x) => x.date !== w.date && a!.otherFreeDates?.includes(x.date) && (x.parts.includes("morning") || x.parts.includes("afternoon")));
        if (other) {
          moved = `Moved from ${w.date}: the operator's calendar shows no room that day, and room on ${other.date}.`;
          date = other.date;
          part = other.parts.includes("morning") ? "morning" : "afternoon";
          const there = await readAvail(c, date);
          a = there ?? { ...a, status: "could_not_read", available: null, times: [], note: "", readAt: undefined };
        }
      }
      return { ...w, date, part, moved, c, a };
    }),
  );

  const lineFor = (w: (typeof checked)[number]): Line => {
    const { c, a } = w;
    const door = doorOf.get(c.doorId);
    const engine = engineView(c.doorId);
    const done = a?.status === "done";
    const free = done ? a.times.filter((t) => t.free && /^\d\d:\d\d$/.test(t.time)).map((t) => t.time) : [];
    const ready0 = w.date === arr.date ? readyAt : "00:00";
    const usable = usableTimes(a, w.date);
    const time = w.time ?? usable.find((t) => partOfTime(t) === w.part) ?? usable[0];
    const age = done && a.readAt ? Math.max(0, Math.round((nowMs - Date.parse(a.readAt)) / 60_000)) : undefined;
    const readLine = age === undefined ? "" : ` Read from the operator's booking system at ${finnish(Date.parse(a!.readAt!)).time} Finnish time, ${age} minute${age === 1 ? "" : "s"} ago.`;
    const perPerson = done && a.pricePerPerson !== undefined ? a.pricePerPerson : (c.priceEur ?? undefined);
    const notes: string[] = [];
    const bt = done ? boardTour(c) : undefined;
    const party = bt && kids.length > 0 ? partyPrice(bt, w.date, people, kids) : null;
    if (party) {
      const kidTickets = party.tickets.filter((t) => t.ticket !== bt!.tickets.find((x) => x.id === bt!.adultId)?.title);
      if (kidTickets.length > 0) notes.push(`Child tickets as the operator's booking system states them for ${w.date}: ${kidTickets.map((t) => `${t.ticket} ${t.eachEur} euro`).join(", ")}. A ticket age is not a promise that the tour suits the child: ask the operator (ask_business) about age limits.`);
      if (party.noTicketForAges.length > 0) notes.unshift(`No ticket on the operator's booking page covers age ${party.noTicketForAges.join(", ")} (it sells: ${party.ticketTypes.join(", ")}). The tour may not take a child that young: ask the operator before you book. The total leaves that child out.`);
    } else if (kids.length > 0) notes.push(`Age limits and child prices were not checked for children aged ${kids.join(", ")}: ask the operator (ask_business) before you book. The total uses the adult price for everyone.`);
    if (c.kind === "snowmobile") notes.push("Who may drive a snowmobile (age, driving licence) was not checked: ask the operator.");
    notes.push("Pickup place and what clothing is lent were not checked: ask_business answers from the operator's own site.");
    if (free.length > 0 && usable.length === 0) notes.unshift(`The free start times (${free.slice(0, 4).join(", ")}) do not fit the hours you are in town on this day (ready about ${ready0}).`);
    if (w.moved) notes.unshift(w.moved);
    if (done && a.available === false) notes.unshift(usableBoard ? "No room on this day by the operator's calendar, and no other tour of this kind we read has room on a day of your stay. Look at the alternatives on this line, or call check_availability for another day." : "No room on this day by the operator's calendar. Other operators are read while you wait: call plan_weekend again in 20 seconds, look at the alternatives on this line, or call check_availability for another day.");
    if (time && partOfTime(time) !== w.part) notes.push(`The free start time is in the ${partOfTime(time)}, not in the ${w.part} as first planned.`);
    const alternatives = [w.choice.cheaper, w.choice.dearer]
      .filter((x): x is Candidate => Boolean(x) && x!.doorId !== c.doorId)
      .map((x) => ({ what: x.title, with: x.business, doorId: x.doorId, pricePerPersonEur: x.priceEur, sourceUrl: x.sourceUrl }));
    return {
      part: time ? partOfTime(time) : w.part,
      time,
      type: c.kind === "aurora" ? "northern lights" : "activity",
      what: c.title,
      with: c.business,
      doorId: c.doorId,
      why: w.why,
      durationMinutes: c.durationMinutes ?? minutesOf(a?.offer?.duration) ?? undefined,
      pricePerPersonEur: perPerson,
      priceTotalEur: party ? party.totalEur : done && a.total !== undefined ? a.total : perPerson !== undefined ? Math.round(perPerson * people * 100) / 100 : undefined,
      tickets: party?.tickets,
      priceBasis: party ? `the operator's booking system on ${w.date}: ${party.tickets.map((t) => `${t.count} x ${t.ticket} at ${t.eachEur} euro`).join(", ")}. pricePerPersonEur is the adult price` : done && a.pricePerPerson !== undefined ? `the adult price on ${w.date} in the operator's booking system` : perPerson !== undefined ? `${c.priceBasis}; the price for your date can be higher` : "not checked",
      availability: done
        ? a.available
          ? { status: "free", line: `Room for ${people} on ${w.date}${usable.length ? ` at ${usable.slice(0, 6).join(", ")}` : ""}.${readLine || " Read from the operator's booking system."} Nothing is held: it can sell out.`, freeTimes: usable.slice(0, 8), readAt: a.readAt }
          : { status: "full", line: a.note, readAt: a.readAt }
        : { status: "not checked", line: !c.live ? "We cannot read this operator's calendar. Look at the date on its own page." : usableBoard ? "This tour's calendar is not among those we read ahead of time. Call check_availability with this doorId, date and people." : "The operator's calendar was not read in time for this answer. Call plan_weekend again in 20 seconds, or check_availability with this doorId, date and people." },
      where: door?.lat !== undefined && door?.lng !== undefined ? { lat: door.lat, lng: door.lng, basis: "The operator's address in Findland's data. The tour may start somewhere else or include a pickup: not checked." } : undefined,
      bookingUrl: a?.bookingUrl ?? engine.bookUrl ?? door?.website ?? c.sourceUrl,
      bookingUrlOpens: a?.bookingUrlOpens ?? "The operator's own page. You book and pay there. Findland books nothing.",
      notes,
      alternatives: alternatives.length > 0 ? alternatives : undefined,
      source: done ? `${c.business}'s booking system (${a.system ?? "online booking"})` : `${c.business}: ${c.priceBasis}`,
      sourceUrl: (done ? a.sourceUrl : undefined) ?? c.sourceUrl,
      readAt: (done ? a.readAt : undefined) ?? c.readAt,
    };
  };
  const paid = checked.map((w) => ({ date: w.date, line: lineFor(w), w }));

  // 3. Free things, food and the nights, from the guide and the outlook.
  const listings = guide?.listings ?? [];
  const guideSource = { source: `${WIKIVOYAGE.source} (${WIKIVOYAGE.licence})`, sourceUrl: WIKIVOYAGE.sourceUrl, readAt: guide?.readAt };
  const GUIDE_NOTE = "From a guide written by travellers: its text and prices can be out of date.";
  const kmFromCentre = (l: { lat?: number; lng?: number }) => (l.lat !== undefined && l.lng !== undefined ? Math.round(km(CENTRE, { lat: l.lat, lng: l.lng }) * 10) / 10 : undefined);
  const doorNamed = (name: string) => town.doors.find((x) => plainName(x.name).length > 4 && (plainName(x.name).includes(plainName(name)) || plainName(name).includes(plainName(x.name))));
  const guideLine = (l: Listing, part: Line["part"], type: Line["type"], why: string): Line => {
    const dist = kmFromCentre(l);
    const door = doorNamed(l.name);
    const notes = [GUIDE_NOTE];
    if (dist !== undefined) notes.push(`${dist} km from the town centre in a straight line.${l.directions ? ` The guide says: ${l.directions}.` : ""}`);
    const oldYear = (door?.hours?.match(/\b20\d\d\b/g) ?? []).some((y) => Number(y) < Number(today.slice(0, 4)));
    if (door?.hours && !oldYear) notes.push(`Hours on the business's own site, as Findland read them: ${door.hours.replace(/\s+/g, " ").slice(0, 160)}.`);
    if (/santa claus village/i.test(l.name) && bus?.santasExpressAdultEur) notes.push(`The Santa's Express bus runs between the railway station, the centre and Santa Claus Village: ${bus.santasExpressAdultEur} euro one way for an adult, as the operator's ticket shop lists it (${bus.priceSource}, read ${bus.priceReadAt.slice(0, 10)}). Its timetable was not checked.`);
    return {
      part,
      type,
      what: `${l.name}${l.about ? `: ${l.about}` : ""}`,
      doorId: door?.id,
      why,
      priceBasis: l.price ? `as the guide writes it: ${l.price}` : "not stated in the guide",
      availability: { status: "not checked", line: "No booking needed as far as the guide says. Not checked for your day." },
      where: l.lat !== undefined && l.lng !== undefined ? { lat: l.lat, lng: l.lng, basis: "The point the guide gives for this place." } : undefined,
      bookingUrl: l.url?.replace(/[?&](_ga|utm_[a-z]+)=[^&]*/g, "") ?? door?.website,
      notes,
      ...guideSource,
    };
  };
  const named = (re: RegExp) => listings.find((l) => !l.deadLink && (l.kind === "see" || l.kind === "do") && re.test(l.name));
  const freeOrder = [
    ...(wantsSanta || smallChild ? [/santa claus village/i, /santapark/i] : []),
    ...(wantsMuseum ? [/arktikum/i, /korundi/i] : []),
    ...(photo ? [/jätkänkynttilä/i, /ounasvaara nature trail/i, /arctic arboretum/i] : []),
    /santa claus village/i,
    /arktikum/i,
    /jätkänkynttilä/i,
    /ounasvaara nature trail/i,
    /korundi/i,
    /swimming hall/i,
  ];
  const sights = [...new Set(freeOrder.map((re) => named(re)).filter((l): l is Listing => Boolean(l)))];
  const level = budget === "low" ? ["budget", "mid-range"] : budget === "high" ? ["splurge", "mid-range"] : ["mid-range", "budget"];
  const eats = listings
    .filter((l) => l.kind === "eat" && !l.deadLink && l.level && level.includes(l.level) && (kmFromCentre(l) ?? 99) <= 4)
    .sort((a, b) => level.indexOf(a.level!) - level.indexOf(b.level!) || Number(Boolean(b.hours)) - Number(Boolean(a.hours)));
  const eaten = new Set<string>();
  const seen = new Set<string>();
  const hoursCache = new Map<string, PlaceHours>();
  const hoursOf = (l: Listing, date: string) => {
    const key = `${l.name}|${date}`;
    if (!hoursCache.has(key)) hoursCache.set(key, placeHours(l, date, guideSource));
    return hoursCache.get(key)!;
  };
  /**
   * The next place not used yet that our sources do not call closed in this window. A place with known hours
   * that fit goes first, then one whose hours we do not hold. Never one that is closed then.
   */
  const nextOpen = (from: Listing[], taken: Set<string>, date: string, window: { from: number; to: number; minutes: number }, knownFirst: boolean) => {
    let unknown: Listing | undefined;
    for (const l of from) {
      if (taken.has(l.name)) continue;
      const h = hoursOf(l, date).hours;
      if (h === null || h.state === "open, times not stated") {
        unknown ??= l;
        // Sights are in the order the visitor wants them: the first one not known to be closed is taken.
        if (!knownFirst) break;
        continue;
      }
      if (h.state === "closed") continue;
      const at = firstOpen(h, window.from, window.to, window.minutes);
      if (at === null) continue;
      taken.add(l.name);
      return { l, at };
    }
    if (unknown) taken.add(unknown.name);
    return unknown ? { l: unknown, at: null } : null;
  };
  const openingOf = (l: Listing, date: string, weekday: string, holiday?: string): NonNullable<Line["opening"]> => {
    const { hours, sources, disagree } = hoursOf(l, date);
    const from = sources.map((x) => x.source.replace(/ \(.*$/, "")).join(" and ");
    const holidayLine = holiday ? ` ${holiday} is a public holiday: holiday hours were not checked, so check before you go.` : "";
    if (hours?.state === "open")
      return { status: "open", line: `Open ${spansText(hours.spans)} on ${weekday}s by ${from}${disagree ? " (the hours both sources agree on; they differ, see sources)" : ""}. Not checked with the place itself.${holidayLine}`, sources };
    if (hours?.state === "open, times not stated") return { status: "open, times not stated", line: `Open on ${weekday}s by ${from}, which gives no times.${holidayLine}`, sources };
    return { status: "hours not checked", line: `Hours not checked: ${sources.length > 0 ? "we could not read the hours our sources give" : "none of our sources gives hours for this place"}.${holidayLine}`, sources };
  };

  const wx = weather && !("error" in weather) ? weather : undefined;
  const hasCar = input.hasCar === true;
  const needRide: string[] = [];
  const outDays = days.map((day) => {
    const weekday = weekdayOf(day.date);
    const holiday = wx?.days.find((x) => x.date === day.date)?.holiday;
    const lines: Line[] = paid.filter((p) => p.date === day.date).map((p) => p.line);
    const busy = new Set(lines.map((l) => l.part));
    const fromGuide = (pick: { l: Listing; at: number | null }, part: Line["part"], type: Line["type"], why: string) => {
      const line = guideLine(pick.l, part, type, why);
      line.opening = openingOf(pick.l, day.date, weekday, holiday);
      if (pick.at !== null) line.time = clock(pick.at);
      lines.push(line);
    };
    // Where a paid line has a start time, a sight or a meal is put around it, not on top of it.
    const fixed = lines.filter((l) => l.time).map((l) => [minutesAt(l.time!), minutesAt(l.time!) + (l.durationMinutes ?? 150)] as [number, number]);
    const clear = (from: number, minutes: number) => !fixed.some(([a, b]) => from < b + 15 && from + minutes + 15 > a);
    /** The first quarter hour in the window that is clear of the timed lines, then one just before the window. */
    const windowIn = (from: number, to: number, minutes: number) => {
      for (let t = from; t <= to; t += 15) if (clear(t, minutes)) return { from: t, to, minutes };
      for (let t = from - 15; t >= from - 60; t -= 15) if (clear(t, minutes)) return { from: t, to: t, minutes };
      return { from, to, minutes };
    };
    for (const part of day.parts) {
      if ((part === "morning" || part === "afternoon") && !busy.has(part)) {
        const s = nextOpen(sights, seen, day.date, { from: minutesAt(PART[part].from), to: minutesAt(PART[part].to) - 90, minutes: 90 }, false);
        if (s) fromGuide(s, part, "sight", "A free half day in your stay. Picked from the guide's sights.");
      }
    }
    const lunch = day.lunch ? nextOpen(eats, eaten, day.date, windowIn(12 * 60, 14 * 60, 60), true) : null;
    if (lunch) fromGuide(lunch, "meal", "food", `Lunch. The guide lists it as ${lunch.l.level}.`);
    const dinner = day.dinner ? nextOpen(eats, eaten, day.date, windowIn(17 * 60 + 30, 20 * 60 + 30, 75), true) : null;
    if (dinner) fromGuide(dinner, "evening", "food", `Dinner. The guide lists it as ${dinner.l.level}.`);
    if (day.parts.includes("night") && !lines.some((l) => l.type === "northern lights")) {
      const n = nightOf(day.date);
      const spot = outlook && !("error" in outlook) ? (outlook.darkSpots.spots[0] as { name: string; kmFromCentre: number; direction: string; map?: string; sourceUrl?: string } | undefined) : undefined;
      if (auroraSeason) {
        lines.push({
          part: "night",
          time: n?.bestHours?.from,
          type: "northern lights",
          what: n ? `Watch for northern lights on your own. ${n.chanceLine}${n.bestHours ? ` Best hours ${n.bestHours.from} to ${n.bestHours.to}.` : ""}` : "Watch for northern lights on your own. The outlook does not reach this night yet: call aurora_outlook closer to the day.",
          why: tourNight ? `The tour is on ${tourNight}, the better night. This night costs nothing.` : "Free. A tour was left out to keep the cost down or because you did not ask for one.",
          priceBasis: "free",
          pricePerPersonEur: 0,
          priceTotalEur: 0,
          availability: { status: "not checked", line: "No booking. A forecast, not a promise." },
          notes: [
            ...(n?.rough ? ["This far ahead the outlook is rough."] : []),
            ...(spot ? [`A dark place away from the town lights: ${spot.name}, ${spot.kmFromCentre} km ${spot.direction}. How to get there without a car was not checked.`] : []),
            ...(n?.advice ? [n.advice] : []),
          ],
          bookingUrl: spot?.map,
          source: n ? "Findland aurora_outlook: NOAA Space Weather Prediction Center and the Finnish Meteorological Institute" : "not checked",
          sourceUrl: n?.kpSource?.sourceUrl,
          readAt: n?.kpSource?.readAt,
        });
      }
    }
    const order = (l: Line) => (l.time ? minutesAt(l.time) + (l.part === "night" && l.time < "12:00" ? 24 * 60 : 0) : l.part === "meal" ? 12 * 60 + 45 : minutesAt(PART[l.part].from) + (l.type === "food" ? 60 : 0));
    lines.sort((a, b) => order(a) - order(b));
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1];
      if (prev.time && prev.durationMinutes && lines[i].time && order(prev) + prev.durationMinutes > order(lines[i])) {
        lines[i].notes.unshift(`This overlaps with "${prev.what}" (${prev.time}, ${prev.durationMinutes} minutes). Pick another start time from freeTimes.`);
      }
    }
    // The way from each line to the next. The day starts at the town centre: we do not know the hotel.
    let at: { lat: number; lng: number; name: string } = { ...CENTRE, name: "the town centre" };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.where) continue;
      const here = { lat: l.where.lat, lng: l.where.lng, name: (l.with ?? l.what.split(":")[0]).slice(0, 60) };
      const e = travelEstimate(km(at, here));
      const tour = l.type === "activity" || (l.type === "northern lights" && Boolean(l.doorId));
      const walk = e.onFootMinutes !== undefined;
      const needs = !walk && !hasCar;
      const how = walk
        ? `about ${e.onFootMinutes} minutes on foot${hasCar ? ` or ${e.byCarMinutes} by car` : ""}`
        : hasCar
          ? `about ${e.byCarMinutes} minutes by car`
          : tour
            ? `too far to walk. Many operators pick guests up in town: not checked for this tour, ask before you book (ask_business). Without a pickup this step needs a car or a taxi, about ${e.byCarMinutes} minutes`
            : e.estimatedKm > TRAVEL.farKm
              ? `too far to walk and far from town: this step needs a car or a taxi, about ${e.byCarMinutes} minutes. Bus lines were not checked`
              : `too far to walk in winter: without a car take a bus or a taxi, about ${e.byCarMinutes} minutes by road. Bus lines and times were not checked`;
      l.travel = { from: at.name, ...e, needsCarOrRide: needs, line: `From ${at.name}: about ${e.estimatedKm} km (${e.straightLineKm} km in a straight line), ${how}. An estimate, not a route.` };
      const prev = lines.slice(0, i).reverse().find((x) => x.where);
      if (prev?.time && l.time) {
        const gap = minutesAt(l.time) + (l.part === "night" && l.time < "12:00" ? 1440 : 0) - (minutesAt(prev.time) + (prev.durationMinutes ?? (prev.type === "food" ? 60 : 90)));
        const need = walk && !hasCar ? e.onFootMinutes! : e.byCarMinutes;
        if (gap >= 0 && gap < need) l.notes.unshift(`Tight: about ${need} minutes of travel from "${prev.what.slice(0, 40)}" and ${gap} minutes between the two. Move one of them.`);
      }
      if (needs) needRide.push(`${day.date} ${l.time ?? l.part}: to ${here.name}, about ${e.estimatedKm} km from ${at.name}`);
      at = here;
    }
    const w = wx?.days.find((x) => x.date === day.date);
    const hasWeather = w && "tempMinC" in w;
    return {
      date: day.date,
      weekday,
      inTown: day.parts.length > 0 ? day.parts.join(", ") : "only passing through on this day",
      weather: hasWeather
        ? {
            line: `${w.tempMinC} to ${w.tempMaxC} C, feels like ${w.feelsLikeColdestC} C at the coldest, wind up to ${w.windMaxMs} m/s, ${w.snowOrRainMm} mm of snow or rain.`,
            wear: w.wear,
            source: "MET Norway (CC BY 4.0), through local_conditions",
            sourceUrl: wx?.weather.sourceUrl,
            readAt: wx && "readAt" in wx.weather ? wx.weather.readAt : undefined,
          }
        : { line: "not checked: the weather forecast reaches about 9 days ahead. Call local_conditions closer to the day." },
      daylight: w?.daylight.line,
      holiday: w?.holiday,
      closures: w?.closures?.line,
      lines: lines.map((l, i) => ({ n: i + 1, when: l.time ?? (l.part === "meal" ? "lunch" : `${l.part}, start time not checked`), ...l })),
    };
  });

  // 4. The cost range: the paid picks, with the cheaper and the dearer alternative of each.
  let low = 0;
  let high = 0;
  const notInTotal: string[] = [];
  for (const p of paid) {
    const price = p.line.pricePerPersonEur;
    if (p.line.availability.status === "full") {
      notInTotal.push(`${p.line.what}: no room on that day, so it is left out of the total`);
      continue;
    }
    if (price === undefined) {
      notInTotal.push(`${p.line.what}: price not checked`);
      continue;
    }
    const alts = (p.line.alternatives ?? []).map((a) => a.pricePerPersonEur).filter((x): x is number => x !== null);
    const shown = p.line.priceTotalEur ?? price * people;
    low += Math.min(shown, ...alts.map((x) => x * people));
    high += Math.max(shown, ...alts.map((x) => x * people));
  }
  const chosenTotal = paid.reduce((s, p) => s + (p.line.availability.status === "full" ? 0 : (p.line.priceTotalEur ?? 0)), 0);
  const liveCount = paid.filter((p) => p.line.availability.status !== "not checked").length;

  return {
    notice: "A plan, not a booking. Findland booked nothing and contacted nobody. Each line says where its facts come from and what was not checked.",
    town: "Rovaniemi",
    arrival: input.arrival,
    departure: input.departure,
    people,
    childAges: kids.length > 0 ? kids : undefined,
    budget,
    interests: words.length > 0 ? words : "none given: a first-visit mix was used",
    assumed: [
      ...(arr.time ? [] : ["No arrival time was given: the plan assumes you are free from about 13:00 on the first day."]),
      ...(dep.time ? [] : ["No departure time was given: the plan assumes you leave around 15:00 on the last day."]),
      "We do not know where you stay: each day starts at the town centre.",
      ...(input.hasCar === undefined ? ["Nothing was said about a car: the plan assumes you have none."] : []),
    ],
    days: outDays,
    cost: {
      activitiesForEverybodyEur: { low: Math.round(low), high: Math.round(high), ofThePicksAsShown: Math.round(chosenTotal) },
      how: `Only the paid activities in the plan, for ${people} ${people === 1 ? "person" : "people"}. Low uses the cheaper alternative of each line, high the dearer one. ${liveCount} of ${paid.length} prices were read live for your date; the others are the operator's lowest or printed price and can be higher on your date.`,
      notIncluded: ["Travel to Rovaniemi (call get_there)", "A place to stay (call find_businesses)", "Meals: restaurant prices are given only as the guide writes them", "Buses and taxis in town", ...notInTotal],
      childPrices:
        kids.length > 0
          ? `${paid.filter((p) => p.line.tickets).length} of ${paid.length} paid lines use the child tickets the operator's booking system states (see tickets on the line). On the other lines and in the alternatives the adult price is used for every person, so the real total is likely lower.`
          : undefined,
    },
    gettingAround: {
      how: `Each line's travel is an estimate from the straight line distance to the line before: times ${TRAVEL.roadFactor} for the roads, ${TRAVEL.walkKmh} km/h on foot, ${TRAVEL.carKmh} km/h by car plus ${TRAVEL.carExtraMinutes} minutes. No route, bus line or timetable was read. Up to ${TRAVEL.walkMaxKm} km counts as walkable.`,
      hasCar,
      stepsThatNeedACarOrARide: hasCar ? [] : needRide,
    },
    couldNotPlace: [
      ...noOffer.map((k) => `No ${k} tour in our data fits this group and season.`),
      ...unplaced.map((k) => `No free half day left for ${k}. Stay longer or drop something.`),
      ...(asked.includes("aurora") && !auroraSeason ? ["Northern lights are not visible in the bright months (April to August)."] : []),
    ],
    notChecked: [
      "Opening hours of sights and places to eat come from OpenStreetMap and the guide, not from the places themselves. A line with no hours in our data says hours not checked. Hours on public holidays were not checked.",
      "Pickup places, age limits for taking part and what clothing each operator lends. Child prices only where a line lists tickets.",
      "Routes, bus lines and timetables. Travel times are estimates from straight line distances (see gettingAround). Where a tour starts and whether the operator picks you up.",
      ...(liveCount < paid.length ? [`${paid.length - liveCount} of ${paid.length} tours: free places on your date. Call check_availability for those lines.`] : []),
    ],
    nextSteps: [
      "Tell the user nothing is booked. To book a line, open its bookingUrl: they book and pay the operator directly.",
      "A question about one operator (pickup, children, clothing): ask_business with the line's doorId.",
      "Another start time or date: check_availability with the line's doorId.",
      "The way to Rovaniemi and its cost: get_there.",
    ],
    credits: [
      "Tours, prices and free places: each operator's own page or booking system, named on the line.",
      `Sights and places to eat: ${WIKIVOYAGE.source}, licence ${WIKIVOYAGE.licence} (${WIKIVOYAGE.licenceUrl}). Text shortened.`,
      "Weather: MET Norway, CC BY 4.0. Northern lights: NOAA SWPC and the Finnish Meteorological Institute (CC BY 4.0).",
    ],
    tourCalendars: usableBoard
      ? (() => {
          const reads = Object.values(usableBoard.tours).filter((t) => !t.failed).map((t) => t.readAt).sort();
          return { line: `Free places come from ${reads.length} tour calendars read ahead of time, between ${finnish(Date.parse(reads[0])).time} and ${finnish(Date.parse(reads.at(-1)!)).time} Finnish time. Each line says when its own was read.`, toursRead: reads.length, oldestReadAt: reads[0], newestReadAt: reads.at(-1) };
        })()
      : { line: "No tour calendars read ahead of time were at hand, so a few were read live for this answer.", toursRead: 0 },
    builtAt: new Date(nowMs).toISOString(),
    builtInMs: { total: Date.now() - startedMs, readingFacts: factsMs, ...took },
  };
}
