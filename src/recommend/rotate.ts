import { scoreOne, tradeOff, whyLines, type Candidate, type Context, type Out, type Scored } from "@/recommend/score";
import type { Traveller } from "@/recommend/traveller";

// THE ORDER. Best first. Results whose scores are within MARGIN of the best one of their group count as
// equal, and among equals the order turns with the day and the caller, so smaller operators get seen.
// A clearly weaker result (more than MARGIN under) never goes above a clearly better one. Each operator
// appears once: its best tour for this traveller.

/** Scores within 2% of the first one of a group count as equal. */
export const MARGIN = 0.02;

// FNV-1a, 32 bit: small, fast, the same on every machine.
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // A last mix, so two texts that differ in one letter land far apart.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export type RankOptions = {
  /** What turns the order among equals: the day and the caller. Missing: no rotation, ties by name. */
  seed?: string;
  margin?: number;
};

export type Ranked = {
  /** One entry per operator, best first. */
  list: Scored[];
  /** Other tours of an operator already in the list, by operator key, best first. */
  alsoFrom: Record<string, Scored[]>;
  /** Tours left out by a hard filter, with the stated reasons. */
  out: (Scored & { out: Out[] })[];
  /** How many entries at the top counted as equal. 1 means the first was clearly ahead. */
  closeAtTop: number;
};

/** Groups of equals in a best-first list: a group is everything within the margin of its first entry. */
export function groupsOf(sorted: Scored[], margin = MARGIN): Scored[][] {
  const groups: Scored[][] = [];
  for (const s of sorted) {
    const g = groups.at(-1);
    if (g && s.total >= g[0].total * (1 - margin)) g.push(s);
    else groups.push([s]);
  }
  return groups;
}

/** The same grouping for any list of results that has a total. */
export function groupsOfBy<T extends { total: number }>(sorted: T[], margin = MARGIN): T[][] {
  const groups: T[][] = [];
  for (const s of sorted) {
    const g = groups.at(-1);
    if (g && s.total >= g[0].total * (1 - margin)) g.push(s);
    else groups.push([s]);
  }
  return groups;
}

export function rank(candidates: Candidate[], traveller: Traveller | undefined, ctx: Context, o: RankOptions = {}): Ranked {
  const scored = candidates.map((c) => scoreOne(c, traveller, ctx));
  const out = scored.filter((s) => s.out.length > 0);
  const byScore = (a: Scored, b: Scored) => b.total - a.total || a.c.id.localeCompare(b.c.id);
  const ok = scored.filter((s) => s.out.length === 0).sort(byScore);

  const first = new Map<string, Scored>();
  const alsoFrom: Record<string, Scored[]> = {};
  for (const s of ok) {
    if (first.has(s.c.operatorKey)) (alsoFrom[s.c.operatorKey] ??= []).push(s);
    else first.set(s.c.operatorKey, s);
  }

  const groups = groupsOf([...first.values()], o.margin ?? MARGIN);
  const seed = o.seed;
  const list = groups.flatMap((g) => (seed === undefined || g.length < 2 ? g : [...g].sort((a, b) => hash(`${seed}|${a.c.operatorKey}`) - hash(`${seed}|${b.c.operatorKey}`) || byScore(a, b))));
  return { list, alsoFrom, out, closeAtTop: groups[0]?.length ?? 0 };
}

/** One result the way a tool answer shows it. */
export function view(s: Scored, next?: Scored, against?: string) {
  return {
    business: s.c.business,
    doorId: s.c.doorId,
    tour: { title: s.c.title },
    kindOfTour: s.c.kind,
    pricePerAdultEur: s.c.priceEur,
    priceBasis: s.c.priceEur === null ? undefined : s.c.priceBasis,
    durationMinutes: s.c.durationMinutes,
    score: { total: s.total, quality: s.quality, fitToYou: s.fit },
    whyThisForYou: whyLines(s),
    tradeOff: next ? tradeOff(s, next, against) : undefined,
    confirmFirst: s.confirmFirst.length ? s.confirmFirst : undefined,
    notKnown: s.missing.length ? s.missing : undefined,
    sourceUrl: s.c.sourceUrl,
    readAt: s.c.readAt,
  };
}

export const CLOSE_NOTE = (n: number) =>
  `The first ${n} were within ${Math.round(MARGIN * 100)}% of each other, so they count as equal. Their order turns with the day and the caller so that smaller operators are seen too. A clearly weaker result never goes above a clearly better one.`;

export const HOW_SCORED =
  "How the order is made: first, tours that stated facts rule out for this traveller are removed (a minimum age or group size stated for that kind of tour, season, needs a car, no places on the date). " +
  "Then quality from evidence we hold: what travellers say and from how many sources, the price against the middle price of the same kind of tour, how fresh and how well sourced the facts are, and whether a date can be checked live. " +
  "A part with no data is left out, not guessed, and thin evidence lowers the score. Then fit to what the traveller said. " +
  "No operator can pay for a place: no money that reaches Findland is part of the score.";
