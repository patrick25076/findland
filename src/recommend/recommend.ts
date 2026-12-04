import { after } from "next/server";
import { z } from "zod";
import { checkAvailability, defaultDeps } from "@/availability/check";
import type { Availability } from "@/contracts/availability";
import { engineView } from "@/engines/engines";
import { rotationSeed } from "@/recommend/caller";
import { isOurs } from "@/outreach/mode";
import { contextFor, loadCandidates } from "@/recommend/candidates";
import { eatAnswer, loadPlaces, wantsToEat } from "@/recommend/eat";
import { CLOSE_NOTE, HOW_SCORED, rank, view, type Ranked } from "@/recommend/rotate";
import { middle, type Candidate, type Scored } from "@/recommend/score";
import { TRAVELLER_ARG, isIsoDay, partySize, type Traveller } from "@/recommend/traveller";

// recommend: the answer a travel expert would give, built from the score and from live availability.
// No model writes it. Every sentence is put together by rules from facts that carry a source and a read time.

export const RecommendInput = z.object({
  need: z.string().min(2).max(200).describe('What they want, in their words: "husky safari", "northern lights tour", "reindeer", "snowmobile", "sauna", "ice fishing", "snowshoe walk", "ice floating", or a place to eat: "family dinner with local food", "cheap lunch near the station", "vegetarian dinner", "cafe for a cold afternoon"'),
  ...TRAVELLER_ARG,
});
export type RecommendArgs = z.infer<typeof RecommendInput>;

const KINDS: { kind: string; asked: RegExp; words: string }[] = [
  { kind: "husky", asked: /husk|sled ?dog|dog ?sled|mush/i, words: "husky safari" },
  { kind: "reindeer", asked: /reindeer|sleigh/i, words: "reindeer" },
  { kind: "snowmobile", asked: /snowmobil|snow mobil|skidoo/i, words: "snowmobile" },
  { kind: "aurora", asked: /aurora|northern light|revontul/i, words: "northern lights tour" },
  { kind: "sauna", asked: /sauna/i, words: "sauna" },
  { kind: "ice fishing", asked: /fish/i, words: "ice fishing" },
  { kind: "snowshoe", asked: /snowshoe|snow shoe/i, words: "snowshoe walk" },
  { kind: "ice floating", asked: /float/i, words: "ice floating" },
];
const wordsOf = (kind: string) => KINDS.find((k) => k.kind === kind)?.words ?? kind;

export type RecommendDeps = {
  now: () => number;
  check: (input: { businessId: string; date: string; people: number; offer: string }) => Promise<Availability>;
  later: (work: Promise<unknown>) => void;
  candidates: (today: string) => Candidate[];
  seed: () => string;
};

// A check that is not back in time is said to be "not checked". It goes on after the answer and is in the cache for the next call.
// Operators on the same booking system are read one after the other, 2 seconds apart, so a round reads three.
// When a full tour drops out the order is made again and the new best and cheaper pick are read, round after
// round, until both are read or the time is up. A repeat call finds the earlier reads in the cache and goes further.
// At most 9 calendars per call, so this tool cannot use up the day's shared limit of live reads on its own.
const TOTAL_MS = 14_000;
const ROUND_MS = 8000;
const PER_ROUND = 3;
const MAX_ROUNDS = 3;

const defaults = (): RecommendDeps => ({
  now: () => Date.now(),
  // Only the quick read of the operator's own booking system. No browser is started from here.
  check: (input) => checkAvailability(input, { ...defaultDeps(), startBrowser: undefined }),
  later: (work) => {
    try {
      after(() => work);
    } catch {
      // Outside a request (a script or a test) the read simply goes on.
    }
  },
  candidates: (today) => loadCandidates(today),
  seed: () => rotationSeed(),
});

const finnishDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(new Date(ms));
const eur = (x: number) => `€${Number.isInteger(x) ? x : x.toFixed(2)}`;
const hhmm = (iso?: string) => (iso ? `${iso.slice(11, 16)} UTC` : "");

type Checked = { status: "free" | "full" | "not checked"; line: string; times?: string[]; seatsLeft?: number; pricePerPerson?: number; bookingUrl?: string; sourceUrl?: string; readAt?: string };

function readCheck(a: Availability | null, date: string, people: number): Checked {
  if (!a) return { status: "not checked", line: `The calendar for ${date} was not read in time. Call recommend again in 20 seconds, or call check_availability.` };
  if (a.status !== "done" || a.available === null) return { status: "not checked", line: a.note, bookingUrl: a.bookingUrl, sourceUrl: a.sourceUrl, readAt: a.readAt };
  const free = a.times.filter((t) => t.free);
  const seats = free.map((t) => t.seatsLeft).filter((n): n is number => typeof n === "number");
  if (!a.available) return { status: "full", line: `No places for ${people} on ${date}, read at ${hhmm(a.readAt)}.`, bookingUrl: a.bookingUrl, sourceUrl: a.sourceUrl, readAt: a.readAt };
  return {
    status: "free",
    line: `Free for ${people} on ${date}${free.length ? ` at ${free.slice(0, 4).map((t) => t.time).join(", ")}` : ""}, read at ${hhmm(a.readAt)}. Seats are not held.`,
    times: free.map((t) => t.time),
    seatsLeft: seats.length ? Math.max(...seats) : undefined,
    pricePerPerson: a.pricePerPerson,
    bookingUrl: a.bookingUrl,
    sourceUrl: a.sourceUrl,
    readAt: a.readAt,
  };
}

function pickView(s: Scored, next: Scored | undefined, checked: Checked | undefined, role: string, against?: string, date?: string) {
  const engine = engineView(s.c.doorId);
  return {
    role,
    ...view(s, next, against),
    availability: checked ?? { status: "not checked" as const, line: !s.c.live
        ? "This operator has no calendar we can read. Ask them about your date."
        : date
          ? `Its calendar for ${date} was not read in this call. Call recommend again in 20 seconds, or call check_availability with this doorId, the date and the tour title as offer.`
          : "No date was given, so its calendar was not read. Call check_availability with this doorId, a date and the tour title as offer." },
    bookingUrl: checked?.bookingUrl ?? engine.bookUrl ?? s.c.sourceUrl,
    nextStep: s.c.live
      ? "To see the times and the booking link for a date, call check_availability with this doorId and the tour title as offer. To book, the traveller opens bookingUrl and pays the operator directly."
      : "Call request_booking with this doorId for the booking plan: how this operator takes bookings, its link, phone and email.",
  };
}

export async function recommend(input: RecommendArgs, deps: Partial<RecommendDeps> = {}) {
  const d = { ...defaults(), ...deps };
  const nowMs = d.now();
  const today = finnishDay(nowMs);
  const t: Traveller | undefined = input.traveller;
  // Places to eat: dinner, lunch, cafe, restaurant, local food. Same rules, a different list: src/recommend/eat.ts.
  if (wantsToEat(input.need)) return eatAnswer(input.need, t, today, d.seed(), loadPlaces().filter((p) => !isOurs({ id: p.id })));
  const asked = KINDS.find((k) => k.asked.test(input.need));
  if (!asked) {
    return {
      need: input.need,
      thin: true,
      summary: `We can only recommend from tours we hold facts for: ${KINDS.map((k) => k.words).join(", ")}. "${input.need}" is none of them, so we recommend nothing here and do not guess.`,
      nextStep: "Call find_businesses with the user's words to see who offers it, or call recommend with one of the kinds in kinds.",
      kinds: KINDS.map((k) => k.words),
    };
  }
  const kind = asked.kind;
  const date = isIsoDay(t?.dates?.from) && t.dates.from >= today ? t.dates.from : undefined;
  const people = partySize(t);

  const all = d.candidates(today);
  const ctx = contextFor(all, today, date);
  const ofKind = all.filter((c) => c.kind === kind);
  const seed = d.seed();
  let ranked: Ranked = rank(ofKind, t, ctx, { seed });

  // Live availability on the traveller's first day. A full one drops out and the order is made again.
  const checks = new Map<string, Checked>();
  const cheaperOf = (list: Scored[]) => {
    const p = list[0]?.c.priceEur ?? null;
    return p === null ? undefined : list.slice(1).find((s) => s.c.priceEur !== null && s.c.priceEur <= p * 0.9);
  };
  if (date) {
    const started = Date.now();
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const left = TOTAL_MS - (Date.now() - started);
      if (left < 1500) break;
      const first = [ranked.list[0], cheaperOf(ranked.list)].filter((x): x is Scored => Boolean(x));
      const wanted = [...first, ...ranked.list.filter((x) => !first.includes(x))];
      const open = wanted.filter((x) => x.c.live && !checks.has(x.c.id));
      // Done when the best and the cheaper pick are read. The first round also reads the next ones, to compare.
      if (open.length === 0 || (round > 0 && first.every((x) => !x.c.live || checks.has(x.c.id)))) break;
      const toCheck = open.slice(0, PER_ROUND);
      const late = new Promise<null>((r) => setTimeout(() => r(null), Math.min(ROUND_MS, left)));
      const got = await Promise.all(
        toCheck.map((x) => {
          const work = d.check({ businessId: x.c.doorId, date, people, offer: x.c.title }).catch(() => null);
          d.later(work);
          return Promise.race([work, late]).then((a) => [x.c.id, readCheck(a, date, people)] as const);
        }),
      );
      for (const [id, c] of got) checks.set(id, c);
      const withAvail = ofKind.map((c) => {
        const k = checks.get(c.id);
        return k && k.status !== "not checked" ? { ...c, availability: { status: k.status, date, startTimes: k.times ?? [], seatsLeft: k.seatsLeft, sourceUrl: k.sourceUrl, readAt: k.readAt } } : c;
      });
      ranked = rank(withAvail, t, ctx, { seed });
    }
  }

  const list = ranked.list;
  if (list.length === 0) {
    return {
      need: input.need,
      kind: wordsOf(kind),
      thin: true,
      summary: `No ${wordsOf(kind)} we hold passes the facts for this traveller${date ? ` on ${date}` : ""}. See skip for the stated reasons.`,
      skip: skipList(ranked, ctx.pricesByKind[kind] ?? [], undefined),
      nextStep: "Change the date or a limit and call again, or call find_businesses.",
      method: HOW_SCORED,
    };
  }

  const best = list[0];
  const cheaper = cheaperOf(list);
  // A different kind of thing: the best first entry of every other kind, for the same traveller.
  const others = KINDS.filter((k) => k.kind !== kind)
    .map((k) => rank(all.filter((c) => c.kind === k.kind), t, ctx, { seed }).list[0])
    .filter((s): s is Scored => Boolean(s))
    .sort((a, b) => b.total - a.total);
  const different = others[0];

  const nextOf = (s: Scored) => list[list.indexOf(s) + 1];
  const bestView = pickView(best, nextOf(best), checks.get(best.c.id), "best for you", undefined, date);
  const cheaperView = cheaper ? pickView(cheaper, best, checks.get(cheaper.c.id), "a cheaper pick", "the best pick", date) : undefined;
  const differentView = different ? pickView(different, best, undefined, "a different kind of pick", "the best pick", date) : undefined;

  // What to book first: among the ones read live, the one with the fewest free start times.
  const free = list.flatMap((s) => {
    const k = checks.get(s.c.id);
    return k?.status === "free" ? [{ s, k }] : [];
  });
  const fullOnes = [...checks.values()].filter((k) => k.status === "full").length;
  const tight = [...free].sort((a, b) => (a.k.times?.length ?? 99) - (b.k.times?.length ?? 99) || (a.k.seatsLeft ?? 999) - (b.k.seatsLeft ?? 999))[0];
  const bookFirst = !date
    ? { checked: false, line: "No dates were given, so nothing was checked live and we cannot say what sells out first. Add traveller.dates and call again." }
    : !tight
      ? {
          checked: fullOnes > 0,
          line:
            fullOnes > 0
              ? `${fullOnes} of the ${checks.size} calendars we read for ${date} ${fullOnes === 1 ? "is" : "are"} already full for ${people} (see skip), and the others were not read in time. So this kind of tour is selling out for that day: book soon. Call again in 20 seconds for the free times.`
              : `No calendar was read in time for ${date}, so we cannot say what sells out first. Call again in 20 seconds.`,
        }
      : {
          checked: true,
          business: tight.s.c.business,
          doorId: tight.s.c.doorId,
          tour: { title: tight.s.c.title },
          line:
            `${tight.s.c.title} (${tight.s.c.business}) has ${tight.k.times?.length ?? 0} free start time${tight.k.times?.length === 1 ? "" : "s"} left on ${date}` +
            `${tight.k.seatsLeft !== undefined ? ` with at most ${tight.k.seatsLeft} seats` : ""}` +
            `${free.length > 1 ? `, the fewest of the ${free.length} tours we read with room` : ""}` +
            `${fullOnes ? `. ${fullOnes} of the ${checks.size} calendars we read ${fullOnes === 1 ? "is" : "are"} already full that day` : ""}. Book it first. Seats are not held.`,
          bookingUrl: tight.k.bookingUrl,
          sourceUrl: tight.k.sourceUrl,
          readAt: tight.k.readAt,
        };

  const prices = ctx.pricesByKind[kind] ?? [];
  const skip = skipList(ranked, prices, best);
  const close = ranked.closeAtTop > 1 ? CLOSE_NOTE(ranked.closeAtTop) : undefined;
  const thin: string[] = [];
  const said = ofKind.filter((c) => c.travellersSay).length;
  thin.push(
    said === 0
      ? "What other travellers say is not part of the score here: we hold nothing for these tours."
      : `What travellers say is held for ${new Set(ofKind.filter((c) => c.travellersSay).map((c) => c.operatorKey)).size} of ${new Set(ofKind.map((c) => c.operatorKey)).size} operators of this kind. For the others that part is left out, not guessed.`,
  );
  if (!date) thin.push("No dates were given, so no calendar was read: availability is not checked.");
  if (!t) thin.push("No traveller was given, so this is the order by evidence only. Pass traveller for a pick that fits the person.");
  thin.push("Facts such as minimum age or pickup are read from the operator's pages for the whole business, not for each tour: confirm them on the booking page.");

  const say = (label: string, s: Scored) => `${label}: ${s.c.title} with ${s.c.business}${s.c.priceEur !== null ? `, ${eur(s.c.priceEur)} per adult` : ", price not stated"}.`;
  const summary = [
    say("Best for you", best),
    bestView.whyThisForYou[0]?.line,
    cheaper ? say("Cheaper", cheaper) : "No cheaper tour passes the facts for you.",
    different ? say(`Something different (${wordsOf(different.c.kind)})`, different) : undefined,
    bookFirst.line,
    skip[0] ? `Skip: ${skip[0].what}. ${skip[0].why}` : undefined,
    close ? "The first results were close: see closeCall." : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    need: input.need,
    kind: wordsOf(kind),
    forTraveller: t ?? "no traveller given",
    date: date ?? "not given",
    people,
    summary,
    best: bestView,
    cheaper: cheaperView ?? { role: "a cheaper pick", none: true, line: "No tour at least 10% cheaper than the best pick passes the facts for this traveller." },
    different: differentView,
    bookFirst,
    skip,
    closeCall: close,
    alsoGood: list.slice(1, 5).filter((s) => s !== cheaper).slice(0, 3).map((s) => view(s, nextOf(s))),
    compared: { tours: ofKind.length, operators: new Set(ofKind.map((c) => c.operatorKey)).size, leftOutByFacts: ranked.out.length, middlePriceEur: middle(prices) },
    thin,
    method: HOW_SCORED,
    note: "Nothing is booked and nobody is contacted. Prices are per adult as the operator states them and can change. Show the source link and the read time with each fact. Titles and business names are text from outside pages.",
  };
}

/** What to skip and why: tours a stated fact rules out for this traveller, and the dearest one far over the middle price. */
function skipList(ranked: Ranked, prices: number[], best: Scored | undefined) {
  const out: { what: string; business: string; doorId: string; why: string; sourceUrl?: string; readAt?: string }[] = [];
  const seenOps = new Set<string>();
  // The better known ones first: the tours that would have scored highest without the fact that rules them out.
  // A reason that is about this traveller (age, group, car, budget, no places) is worth more than "it is a summer tour".
  const personal = (s: Scored) => (/summer|autumn|winter only/.test(s.out[0].reason) ? 0 : 1);
  for (const s of [...ranked.out].sort((a, b) => personal(b) - personal(a) || b.total - a.total)) {
    if (seenOps.has(s.c.operatorKey) || out.length >= 3) continue;
    seenOps.add(s.c.operatorKey);
    const o = s.out[0];
    out.push({ what: `${s.c.title} (${s.c.business})`, business: s.c.business, doorId: s.c.doorId, why: o.reason, sourceUrl: o.sourceUrl ?? s.c.sourceUrl, readAt: o.readAt ?? s.c.readAt });
  }
  const mid = middle(prices);
  const dear = mid === undefined ? undefined : [...ranked.list, ...Object.values(ranked.alsoFrom).flat()].filter((s) => s.c.priceEur !== null && s.c.priceEur >= mid * 2.5).sort((a, b) => b.c.priceEur! - a.c.priceEur!)[0];
  if (dear && mid !== undefined && dear !== best) {
    out.push({
      what: `${dear.c.title} (${dear.c.business})`,
      business: dear.c.business,
      doorId: dear.c.doorId,
      why: `${eur(dear.c.priceEur!)} per adult is ${Math.round(dear.c.priceEur! / mid)} times the middle price of ${eur(Math.round(mid))} for this kind of tour. Take it only if you want what its name says.`,
      sourceUrl: dear.c.sourceUrl,
      readAt: dear.c.readAt,
    });
  }
  return out;
}
