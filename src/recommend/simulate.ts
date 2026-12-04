import { MARGIN, rank } from "@/recommend/rotate";
import type { Candidate, Context } from "@/recommend/score";
import type { Traveller } from "@/recommend/traveller";

// Numbers for the question "is it still the same five for everybody, and did quality drop?".
// 200 made up travellers, the same ones on every run (a fixed seed), each asking for each kind of tour.

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function travellers(n: number, seed = 2026): Traveller[] {
  const r = mulberry32(seed);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  return Array.from({ length: n }, () => {
    const kids = r() < 0.35 ? Array.from({ length: 1 + Math.floor(r() * 2) }, () => Math.floor(r() * 16) + 1) : [];
    const avoid = ["cold for long", "crowds", "early starts"].filter(() => r() < 0.2);
    const t: Traveller = { adults: 1 + Math.floor(r() * 3) };
    if (kids.length) t.children = kids;
    const b = r();
    if (b < 0.75) t.budget = pick(["low", "mid", "high"] as const);
    else if (b < 0.9) t.budget = pick([80, 120, 150, 200, 300]);
    if (r() < 0.5) t.pace = pick(["relaxed", "normal", "active"] as const);
    if (r() < 0.7) t.hasCar = r() < 0.3;
    if (avoid.length) t.avoid = avoid;
    if (r() < 0.4) t.interests = [pick(["photography", "campfire", "sauna", "private", "farm", "safari"])];
    if (r() < 0.3) t.languages = [pick(["English", "German", "French", "Spanish", "Chinese"])];
    return t;
  });
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const r3 = (x: number) => Math.round(x * 1000) / 1000;

export type SimRow = {
  kind: string;
  tours: number;
  operators: number;
  /** The old way: one order for everybody. */
  before: { operatorsInTop3: number; meanQualityTop3: number };
  /** Fit to the traveller, no rotation. */
  fitOnly: { operatorsInTop3: number; meanScoreTop3: number };
  /** Fit to the traveller and rotation among equals. */
  after: { operatorsInTop3: number; meanScoreTop3: number; meanQualityTop3: number };
  /** How much the mean score of the top three fell because of rotation, in percent. */
  dropFromRotationPct: number;
  /** Times a result stood above one that was clearly better (more than the margin). Must be 0. */
  weakerAboveBetter: number;
  /** Times two results of one operator were in the top five. Must be 0. */
  sameOperatorTwiceInTop5: number;
  shareOfListsCloseAtTop: number;
};

export function simulate(all: Candidate[], ctx: Context, kinds: string[], n = 200, day = "2026-12-04"): SimRow[] {
  const people = travellers(n);
  return kinds.map((kind) => {
    const cands = all.filter((c) => c.kind === kind);
    const base = rank(cands, undefined, ctx).list.slice(0, 3);
    const opsFit = new Set<string>();
    const opsAfter = new Set<string>();
    const scoreFit: number[] = [];
    const scoreAfter: number[] = [];
    const qualityAfter: number[] = [];
    let weakerAboveBetter = 0;
    let twice = 0;
    let close = 0;
    people.forEach((t, i) => {
      const fit = rank(cands, t, ctx).list.slice(0, 3);
      const turned = rank(cands, t, ctx, { seed: `${day}|caller-${i}` });
      const top = turned.list.slice(0, 3);
      fit.forEach((s) => opsFit.add(s.c.operatorKey));
      top.forEach((s) => opsAfter.add(s.c.operatorKey));
      scoreFit.push(mean(fit.map((s) => s.total)));
      scoreAfter.push(mean(top.map((s) => s.total)));
      qualityAfter.push(mean(top.map((s) => s.quality)));
      if (turned.closeAtTop > 1) close++;
      const l = turned.list;
      for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) if (l[b].total * (1 - MARGIN) > l[a].total + 1e-9) weakerAboveBetter++;
      const five = l.slice(0, 5).map((s) => s.c.operatorKey);
      if (new Set(five).size !== five.length) twice++;
    });
    const mFit = mean(scoreFit);
    const mAfter = mean(scoreAfter);
    return {
      kind,
      tours: cands.length,
      operators: new Set(cands.map((c) => c.operatorKey)).size,
      before: { operatorsInTop3: new Set(base.map((s) => s.c.operatorKey)).size, meanQualityTop3: r3(mean(base.map((s) => s.quality))) },
      fitOnly: { operatorsInTop3: opsFit.size, meanScoreTop3: r3(mFit) },
      after: { operatorsInTop3: opsAfter.size, meanScoreTop3: r3(mAfter), meanQualityTop3: r3(mean(qualityAfter)) },
      dropFromRotationPct: mFit ? Math.round(((mFit - mAfter) / mFit) * 10000) / 100 : 0,
      weakerAboveBetter,
      sameOperatorTwiceInTop5: twice,
      shareOfListsCloseAtTop: r3(close / n),
    };
  });
}
