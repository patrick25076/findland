import { avoids, partySize, youngest, type Traveller } from "@/recommend/traveller";

// THE SCORE. Pure: no network, no clock, no store. Three steps, in this order:
// 1. hard filters, from stated facts only (a missing fact never removes anything)
// 2. quality, from evidence we hold (a part with no data is left out, never guessed, and thin evidence lowers the score)
// 3. fit to the traveller (only the parts the traveller told us about)
// NO POSITION CAN BE BOUGHT. A Candidate has no field for money that reaches Findland, and nothing of
// that sort may be read here. score.test.ts fails when such a word appears in this folder's scoring files.

export type Sourced<T> = { value: T; sourceUrl: string; readAt?: string; evidence?: string };

export type Candidate = {
  id: string;
  /** One operator may sit behind several listings. Two results with the same key never share the top five. */
  operatorKey: string;
  doorId: string;
  business: string;
  title: string;
  kind: string;
  priceEur: number | null;
  priceBasis?: string;
  durationMinutes: number | null;
  /** True when the operator's calendar can be read for a date. */
  live: boolean;
  sourceUrl: string;
  readAt?: string;
  facts: {
    minimumAge?: Sourced<number>;
    smallChildren?: Sourced<"yes" | "no">;
    season?: Sourced<"winter" | "summer" | "all year">;
    groupSizeMax?: Sourced<number>;
    needsCar?: Sourced<"yes" | "no">;
    setting?: Sourced<"indoor" | "outdoor" | "both">;
    hotelPickup?: Sourced<"yes" | "no">;
    languages?: Sourced<string[]>;
  };
  /** What travellers say, when we hold it: share of good mentions and how many separate sources. */
  travellersSay?: { goodShare: number; sources: number; line?: string; sourceUrls: string[]; readAt?: string };
  /** How many dated readings of this tour's price we hold. */
  priceReadings?: number;
  /** Read live for the asked date. Missing when it was not read. */
  availability?: { status: "free" | "full"; date: string; startTimes: string[]; seatsLeft?: number; sourceUrl?: string; readAt?: string };
};

export type Context = {
  /** Today in Finland, YYYY-MM-DD. */
  today: string;
  /** The day the traveller asks about. Missing: today is used for the season only. */
  date?: string;
  /** Per kind: the prices of all tours of that kind, sorted from low to high. */
  pricesByKind: Record<string, number[]>;
};

export type Part = { name: string; value: number; weight: number; line: string; sourceUrl?: string; readAt?: string };
export type Out = { reason: string; sourceUrl?: string; readAt?: string };
export type Scored = {
  c: Candidate;
  out: Out[];
  quality: number;
  fit: number | null;
  total: number;
  qualityParts: Part[];
  fitParts: Part[];
  /** Evidence we did not hold, in plain words. */
  missing: string[];
  /** Limits stated somewhere on the business's pages that may or may not be about this tour. They remove nothing. */
  confirmFirst: WhyLine[];
};

export const QUALITY_WEIGHTS = { travellers: 0.3, price: 0.25, facts: 0.25, live: 0.2 } as const;
/** Share of the total that comes from quality when the traveller told us something. The rest is fit. */
export const QUALITY_SHARE = 0.85;
export const MIN_PRICES_FOR_MIDDLE = 5;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const round = (x: number) => Math.round(x * 1000) / 1000;
const eur = (x: number) => `€${Number.isInteger(x) ? x : x.toFixed(2)}`;
const day = (iso?: string) => iso?.slice(0, 10);

export function middle(sorted: number[]): number | undefined {
  if (sorted.length === 0) return undefined;
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

const KIND_WORDS: Record<string, RegExp> = {
  husky: /husk|sled ?dog|mushing/i,
  reindeer: /reindeer/i,
  snowmobile: /snowmobil/i,
  aurora: /aurora|northern light/i,
  sauna: /sauna/i,
  "ice fishing": /ice ?fishing/i,
  snowshoe: /snowshoe/i,
  "ice floating": /floating/i,
};
/**
 * Facts are read per business, from one of its pages. A limit (minimum age, group size) removes a tour only when
 * its sentence or its page is plainly about this kind of tour. Otherwise it may belong to another tour of the
 * same business, so it is shown as something to confirm and removes nothing.
 */
export function aboutThisKind(f: Sourced<unknown>, kind: string): boolean {
  const text = `${f.evidence ?? ""} ${f.sourceUrl.replace(/[-_/]+/g, " ")}`;
  return Boolean(KIND_WORDS[kind]?.test(text));
}

const SUMMER_TITLE = /summer|autumn|midnight sun|canoe|kayak|\bsup\b|on wheels|\bkart\b/i;
const ANIMALS = /husk|dog|reindeer|horse|pony|alpaca|animal|zoo|wildlife/i;
const FAMILY_TITLE = /family|famil|kid|child|mini|short/i;
const PRIVATE_TITLE = /private|vip|exclusive|charter|luxury/i;
const SMALL_GROUP_TITLE = /small[- ]group|private/i;

const isWinter = (date: string) => {
  const m = Number(date.slice(5, 7));
  return m >= 11 || m <= 4;
};

/** Step 1. Reasons this tour cannot be recommended to this traveller. Facts only: nothing here is guessed. */
export function hardFilters(c: Candidate, t: Traveller | undefined, ctx: Context): Out[] {
  const out: Out[] = [];
  const f = c.facts;
  const young = youngest(t);
  const when = ctx.date ?? ctx.today;
  const winter = isWinter(when);

  if (c.availability?.status === "full") {
    out.push({ reason: `No places on ${c.availability.date} for ${partySize(t)} people, read from the operator's own calendar.`, sourceUrl: c.availability.sourceUrl, readAt: c.availability.readAt });
  }
  // Children's safety: for a baby or toddler (under 3), an age limit on any of the business's pages removes the
  // tour, unless the sentence is about who may drive. Better to miss a tour than to send a baby on one that does
  // not take them. For older children the limit must be about this kind of tour, as before.
  const anyPage = (x: Sourced<unknown>) => young !== undefined && young < 3 && !/\bdriv/i.test(x.evidence ?? "");
  if (young !== undefined && f.minimumAge && f.minimumAge.value > young && (aboutThisKind(f.minimumAge, c.kind) || anyPage(f.minimumAge))) {
    const maybe = aboutThisKind(f.minimumAge, c.kind) ? "" : " (stated on one of their pages)";
    out.push({ reason: `Minimum age ${f.minimumAge.value}${maybe}, your youngest is ${young}.`, sourceUrl: f.minimumAge.sourceUrl, readAt: f.minimumAge.readAt });
  } else if (young !== undefined && young < 7 && f.smallChildren?.value === "no" && (aboutThisKind(f.smallChildren, c.kind) || anyPage(f.smallChildren))) {
    out.push({ reason: `Their pages say it does not suit small children, your youngest is ${young}.`, sourceUrl: f.smallChildren.sourceUrl, readAt: f.smallChildren.readAt });
  } else if (young !== undefined && young < 3 && c.kind === "snowmobile" && f.smallChildren?.value !== "yes" && !(f.minimumAge && f.minimumAge.value <= young)) {
    // A baby or toddler on a snowmobile safari only when the operator itself says small children come along.
    out.push({ reason: `Their pages do not say a child of ${young} can come on a snowmobile safari. Ask the operator first.`, sourceUrl: c.sourceUrl, readAt: c.readAt });
  }
  if (f.season && f.season.value !== "all year" && (f.season.value === "winter") !== winter) {
    out.push({ reason: `Runs in ${f.season.value} only, and ${when} is in ${winter ? "winter" : "summer"}.`, sourceUrl: f.season.sourceUrl, readAt: f.season.readAt });
  } else if (winter && SUMMER_TITLE.test(c.title)) {
    out.push({ reason: `The tour's own name says it is a summer or autumn tour, and ${when} is in winter.`, sourceUrl: c.sourceUrl, readAt: c.readAt });
  }
  if (t && f.groupSizeMax && aboutThisKind(f.groupSizeMax, c.kind) && f.groupSizeMax.value < partySize(t)) {
    out.push({ reason: `Takes at most ${f.groupSizeMax.value} people, you are ${partySize(t)}.`, sourceUrl: f.groupSizeMax.sourceUrl, readAt: f.groupSizeMax.readAt });
  }
  if (t?.hasCar === false && f.needsCar?.value === "yes" && f.hotelPickup?.value !== "yes") {
    out.push({ reason: "Needs a car to get there and their pages state no pickup. You have no car.", sourceUrl: f.needsCar.sourceUrl, readAt: f.needsCar.readAt });
  }
  if (avoids(t, /animal/i) && (ANIMALS.test(c.kind) || ANIMALS.test(c.title))) {
    out.push({ reason: "You asked to avoid animals.", sourceUrl: c.sourceUrl, readAt: c.readAt });
  }
  if (typeof t?.budget === "number" && c.priceEur !== null && c.priceEur > t.budget * 2) {
    out.push({ reason: `${eur(c.priceEur)} per person is more than twice your limit of ${eur(t.budget)}.`, sourceUrl: c.sourceUrl, readAt: c.readAt });
  }
  return out;
}

function ageDays(readAt: string | undefined, today: string): number | undefined {
  const t = readAt ? Date.parse(readAt) : NaN;
  if (Number.isNaN(t)) return undefined;
  return Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - t) / 86_400_000));
}

/** Step 2. Quality from the evidence we hold. */
export function qualityOf(c: Candidate, ctx: Context): { value: number; parts: Part[]; missing: string[] } {
  const parts: Part[] = [];
  const missing: string[] = [];
  const W = QUALITY_WEIGHTS;

  const say = c.travellersSay;
  if (say && say.sources > 0) {
    // One source alone moves the score little: two neutral sources are counted with it.
    const value = (say.goodShare * say.sources + 0.5 * 2) / (say.sources + 2);
    parts.push({
      name: "travellers",
      value,
      weight: W.travellers,
      line: say.line ?? `Travellers: ${Math.round(say.goodShare * 100)}% good mentions across ${say.sources} source${say.sources === 1 ? "" : "s"}.`,
      sourceUrl: say.sourceUrls[0],
      readAt: say.readAt,
    });
  } else missing.push("what travellers say");

  const prices = ctx.pricesByKind[c.kind] ?? [];
  const mid = middle(prices);
  if (c.priceEur !== null && mid !== undefined && prices.length >= MIN_PRICES_FOR_MIDDLE) {
    const r = c.priceEur / mid;
    if (r < 0.4) {
      missing.push("a price that can be compared (it is far under the middle price, so it is probably a short visit and not the same thing)");
    } else {
      const pct = Math.round(Math.abs(r - 1) * 100);
      parts.push({
        name: "price",
        value: clamp(1.25 - 0.5 * r),
        weight: W.price,
        line: `${eur(c.priceEur)} per adult, ${pct === 0 ? "the same as" : `${pct}% ${r < 1 ? "under" : "over"}`} the middle price of ${eur(Math.round(mid))} for ${prices.length} ${c.kind} tours.`,
        sourceUrl: c.sourceUrl,
        readAt: c.readAt,
      });
    }
  } else missing.push(c.priceEur === null ? "a price" : "enough prices of the same kind to compare");

  const stated = Object.values(c.facts).filter(Boolean).length + (c.priceEur !== null ? 1 : 0) + (c.durationMinutes !== null ? 1 : 0) + (c.priceReadings && c.priceReadings >= 4 ? 1 : 0);
  const age = ageDays(c.readAt, ctx.today);
  const fresh = age === undefined ? undefined : age <= 7 ? 1 : age <= 30 ? 0.8 : age <= 90 ? 0.5 : 0.25;
  const sourced = clamp(stated / 6);
  parts.push({
    name: "facts",
    value: fresh === undefined ? sourced : 0.5 * fresh + 0.5 * sourced,
    weight: W.facts,
    line: `${stated} fact${stated === 1 ? "" : "s"} with a source${age === undefined ? "" : `, read ${age === 0 ? "today" : age === 1 ? "yesterday" : `${age} days ago`} (${day(c.readAt)})`}.`,
    sourceUrl: c.sourceUrl,
    readAt: c.readAt,
  });
  if (fresh === undefined) missing.push("the time the facts were read");

  const a = c.availability;
  parts.push({
    name: "live",
    value: c.live || a ? 1 : 0,
    weight: W.live,
    line:
      a?.status === "free"
        ? `Free on ${a.date}${a.startTimes.length ? ` at ${a.startTimes.slice(0, 4).join(", ")}` : ""}, read from the operator's calendar.`
        : c.live
          ? "Its calendar can be read live, so a date can be checked before you book."
          : "No calendar we can read: ask the operator about your date.",
    sourceUrl: a?.sourceUrl ?? c.sourceUrl,
    readAt: a?.readAt ?? c.readAt,
  });

  const all = Object.values(W).reduce((s, w) => s + w, 0);
  const held = parts.reduce((s, p) => s + p.weight, 0);
  const mean = parts.reduce((s, p) => s + p.weight * p.value, 0) / held;
  // Thin evidence lowers the score: with every part present the factor is 1, with none it would be 0.6.
  return { value: round(mean * (0.6 + 0.4 * (held / all))), parts, missing };
}

function shareBelow(sorted: number[], price: number): number {
  if (sorted.length < 2) return 0.5;
  return sorted.filter((p) => p < price).length / (sorted.length - 1);
}

/** Step 3. How well it fits what the traveller told us. null when they told us nothing we can use. */
export function fitOf(c: Candidate, t: Traveller | undefined, ctx: Context): { value: number | null; parts: Part[] } {
  if (!t) return { value: null, parts: [] };
  const parts: Part[] = [];
  const f = c.facts;
  const add = (name: string, value: number, weight: number, line: string, src?: { sourceUrl?: string; readAt?: string }) =>
    parts.push({ name, value: clamp(value), weight, line, sourceUrl: src?.sourceUrl ?? c.sourceUrl, readAt: src?.readAt ?? c.readAt });
  const mins = c.durationMinutes;
  const h = mins === null ? 0 : Math.round((mins / 60) * 10) / 10;
  const hours = mins === null ? "" : mins < 60 ? `${mins} minutes` : `${h} hour${h === 1 ? "" : "s"}`;

  if (t.budget !== undefined && c.priceEur !== null) {
    const priv = PRIVATE_TITLE.test(c.title);
    if (typeof t.budget === "number") {
      const over = c.priceEur / t.budget - 1;
      add("budget", over <= 0 ? 1 : 1 - over * 2, 0.3, over <= 0 ? `${eur(c.priceEur)} per person is inside your limit of ${eur(t.budget)}.` : `${eur(c.priceEur)} per person is ${Math.round(over * 100)}% over your limit of ${eur(t.budget)}.`);
    } else {
      const prices = ctx.pricesByKind[c.kind] ?? [];
      if (prices.length >= MIN_PRICES_FOR_MIDDLE) {
        const p = shareBelow(prices, c.priceEur);
        const v = t.budget === "low" ? 1 - p : t.budget === "mid" ? 1 - Math.abs(p - 0.5) * 1.4 : 0.4 + 0.6 * p;
        const where = p < 0.34 ? "in the cheaper third" : p > 0.66 ? "in the dearer third" : "in the middle third";
        add("budget", priv && t.budget !== "high" ? v * 0.5 : v, 0.3, `${eur(c.priceEur)} is ${where} of ${c.kind} tours, and your budget is ${t.budget}.${priv && t.budget !== "high" ? " It is a private tour." : ""}`);
      }
    }
  }

  if (t.budget !== undefined && t.budget !== "high" && c.priceEur === null && PRIVATE_TITLE.test(c.title)) {
    add("budget", 0.2, 0.3, "It is a private tour and its price is not stated. Private tours usually cost more, and your budget is not high.");
  }

  const young = youngest(t);
  const mayNotSuit = young !== undefined && ((f.minimumAge && f.minimumAge.value > young) || (young < 7 && f.smallChildren?.value === "no"));
  if (young !== undefined && mayNotSuit) {
    // The limit was read on a page that may be about another tour, so it removes nothing. It still counts against the fit.
    const limit = f.minimumAge && f.minimumAge.value > young ? f.minimumAge : f.smallChildren!;
    add("children", 0.2, 0.25, `One of their pages states an age limit that your youngest (${young}) does not meet. It may be about another tour.`, limit);
  } else if (young !== undefined) {
    if (young < 7) {
      if (f.smallChildren?.value === "yes" && (aboutThisKind(f.smallChildren, c.kind) || young >= 3)) add("children", 1, 0.25, `Their pages say it suits small children, your youngest is ${young}.`, f.smallChildren);
      else if (f.smallChildren?.value === "yes") add("children", 0.5, 0.25, `One of their pages says small children are welcome, your youngest is ${young}. It may be about another tour: ask first.`, f.smallChildren);
      else if (FAMILY_TITLE.test(c.title)) add("children", 0.9, 0.25, `The tour's name says it is made for families or is short, your youngest is ${young}.`);
      else if (mins !== null && mins > 240) add("children", 0.2, 0.25, `${hours} is long for a child of ${young}.`);
      else if (mins !== null && mins <= 120) add("children", 0.7, 0.25, `${hours} is short enough for a child of ${young}. Their pages do not say whether small children can come.`);
    } else if (f.minimumAge && aboutThisKind(f.minimumAge, c.kind) && f.minimumAge.value <= young) {
      add("children", 1, 0.25, `Minimum age ${f.minimumAge.value}, your youngest is ${young}.`, f.minimumAge);
    }
  }

  if (t.pace && t.pace !== "normal" && mins !== null) {
    const v = t.pace === "relaxed" ? (mins <= 150 ? 1 : mins <= 240 ? 0.6 : 0.2) : mins >= 180 ? 1 : mins >= 120 ? 0.7 : 0.4;
    add("pace", v, 0.15, `${hours} ${v >= 0.7 ? "suits" : "does not suit"} ${t.pace === "active" ? "an" : "a"} ${t.pace} pace.`);
  }

  if (avoids(t, /cold/i) && (mins !== null || f.setting)) {
    const inside = f.setting?.value === "indoor" || f.setting?.value === "both";
    const v = Math.max(mins === null ? 0 : mins <= 120 ? 1 : mins <= 180 ? 0.6 : 0.2, inside ? 0.8 : 0);
    add("cold", v, 0.2, inside ? "Part of it is indoors, so you are not out in the cold the whole time." : `${hours} outside${v >= 0.6 ? ": short enough if the cold is a worry" : ": long if the cold is a worry"}.`, inside ? f.setting : undefined);
  }

  if (avoids(t, /crowd/i)) {
    if (f.groupSizeMax) add("crowds", f.groupSizeMax.value <= 8 ? 1 : f.groupSizeMax.value <= 16 ? 0.6 : 0.2, 0.2, `Groups of at most ${f.groupSizeMax.value}, and you want to avoid crowds.`, f.groupSizeMax);
    else if (SMALL_GROUP_TITLE.test(c.title)) add("crowds", 0.9, 0.2, "The tour's name says small group or private, and you want to avoid crowds.");
  }

  const starts = c.availability?.status === "free" ? c.availability.startTimes : [];
  if (avoids(t, /early/i) && starts.length > 0) {
    const late = starts.filter((s) => s >= "09:00");
    add("early starts", late.length ? 1 : 0.1, 0.15, late.length ? `Starts at ${late.slice(0, 3).join(", ")}: no early start.` : `Only early starts on that day (${starts.slice(0, 3).join(", ")}).`, c.availability);
  }

  if (t.hasCar === false && f.hotelPickup) {
    add("no car", f.hotelPickup.value === "yes" ? 1 : 0.3, 0.15, f.hotelPickup.value === "yes" ? "Pickup is included, and you have no car." : "Their pages say there is no pickup, and you have no car.", f.hotelPickup);
  }

  if (t.languages?.length && f.languages?.value.length) {
    const theirs = f.languages.value.map((l) => l.toLowerCase());
    const hit = t.languages.find((l) => theirs.some((x) => x.startsWith(l.toLowerCase().slice(0, 4))));
    add("language", hit ? 1 : 0.3, 0.1, hit ? `Their pages list ${hit} as a language.` : `Their pages list ${f.languages.value.slice(0, 4).join(", ")}, none of yours.`, f.languages);
  }

  const liked = (t.interests ?? []).filter((w) => w.length > 2 && !KIND_WORDS[c.kind]?.test(w) && c.title.toLowerCase().includes(w.toLowerCase().replace(/y$/, "")));
  if (liked.length) add("interests", 1, 0.2, `The tour's name has ${liked.slice(0, 2).join(" and ")}, which you said you like.`);

  if (parts.length === 0) return { value: null, parts };
  return { value: round(parts.reduce((s, p) => s + p.weight * p.value, 0) / parts.reduce((s, p) => s + p.weight, 0)), parts };
}

export type WhyLine = { line: string; sourceUrl?: string; readAt?: string };

/** Limits found on another page of the business: said, with the page, so the traveller confirms them. */
export function confirmFirst(c: Candidate, t: Traveller | undefined): WhyLine[] {
  const out: WhyLine[] = [];
  const f = c.facts;
  const young = youngest(t);
  const at = (x: Sourced<unknown>) => ({ sourceUrl: x.sourceUrl, readAt: x.readAt });
  if (young !== undefined && f.minimumAge && !aboutThisKind(f.minimumAge, c.kind) && f.minimumAge.value > young) {
    out.push({ line: `One of their pages states a minimum age of ${f.minimumAge.value}, and your youngest is ${young}. We cannot tell whether it is about this tour: confirm it before you book.`, ...at(f.minimumAge) });
  } else if (young !== undefined && young < 7 && f.smallChildren?.value === "no" && !aboutThisKind(f.smallChildren, c.kind)) {
    out.push({ line: `One of their pages says it does not suit small children. We cannot tell whether it is about this tour: confirm it before you book.`, ...at(f.smallChildren) });
  }
  if (t && f.groupSizeMax && !aboutThisKind(f.groupSizeMax, c.kind) && f.groupSizeMax.value < partySize(t)) {
    out.push({ line: `One of their pages states groups of at most ${f.groupSizeMax.value}, and you are ${partySize(t)}. Confirm that they take your group.`, ...at(f.groupSizeMax) });
  }
  return out;
}

export function scoreOne(c: Candidate, t: Traveller | undefined, ctx: Context): Scored {
  const q = qualityOf(c, ctx);
  const fit = fitOf(c, t, ctx);
  const total = fit.value === null ? q.value : round(QUALITY_SHARE * q.value + (1 - QUALITY_SHARE) * fit.value);
  return { c, out: hardFilters(c, t, ctx), quality: q.value, fit: fit.value, total, qualityParts: q.parts, fitParts: fit.parts, missing: q.missing, confirmFirst: confirmFirst(c, t) };
}

/** "Why this for you": two or three plain lines, the ones that moved the score most, each with its source. */
export function whyLines(s: Scored): WhyLine[] {
  const strong = (p: Part) => p.weight * p.value;
  const fit = [...s.fitParts].filter((p) => p.value >= 0.6).sort((a, b) => strong(b) - strong(a)).slice(0, 2);
  const quality = [...s.qualityParts].filter((p) => p.value >= 0.5).sort((a, b) => strong(b) - strong(a)).slice(0, 3 - fit.length);
  const lines = [...fit, ...quality];
  const picked = lines.length >= 2 ? lines : [...lines, ...[...s.qualityParts].sort((a, b) => strong(b) - strong(a)).filter((p) => !lines.includes(p))].slice(0, 2);
  return picked.map((p) => ({ line: p.line, sourceUrl: p.sourceUrl, readAt: p.readAt }));
}

/** What you give up by taking a instead of b, in one line. */
export function tradeOff(a: Scored, b: Scored, against = "the next one"): string {
  const bits: string[] = [];
  const pa = a.c.priceEur;
  const pb = b.c.priceEur;
  if (pa !== null && pb !== null && pa !== pb) bits.push(`it costs ${eur(Math.abs(pa - pb))} ${pa > pb ? "more" : "less"} per adult`);
  else if (pa === null && pb !== null) bits.push(`its price is not stated, the other costs ${eur(pb)}`);
  const da = a.c.durationMinutes;
  const db = b.c.durationMinutes;
  if (da !== null && db !== null && Math.abs(da - db) >= 30) bits.push(`it is ${Math.abs(da - db)} minutes ${da > db ? "longer" : "shorter"}`);
  if (a.c.live !== b.c.live) bits.push(a.c.live ? "only this one has a calendar we can read live" : "the other one has a calendar we can read live, this one does not");
  const weak = a.fitParts.find((p) => p.value < 0.5);
  const otherStrong = weak && b.fitParts.find((p) => p.name === weak.name && p.value >= 0.6);
  if (weak && otherStrong) bits.push(`the other fits better on ${weak.name}`);
  const next = `${b.c.title} (${b.c.business})`;
  if (bits.length === 0) return `Against ${against}, ${next}: no clear difference in the facts we hold.`;
  return `Against ${against}, ${next}: ${bits.slice(0, 3).join(", ")}.`;
}
