// Run: pnpm dlx tsx scripts/recommend/simulate.ts
import { contextFor, loadCandidates } from "@/recommend/candidates";
import { simulate } from "@/recommend/simulate";

const today = new Date().toISOString().slice(0, 10);
const all = loadCandidates(today);
const rows = simulate(all, contextFor(all, today), ["husky", "aurora", "reindeer", "snowmobile"], 200, today);
console.log(`200 simulated travellers, ${all.length} tours, day ${today}`);
console.table(
  rows.map((r) => ({
    kind: r.kind,
    tours: r.tours,
    operators: r.operators,
    "top3 operators before": r.before.operatorsInTop3,
    "fit only": r.fitOnly.operatorsInTop3,
    "fit + rotation": r.after.operatorsInTop3,
    "score top3 fit only": r.fitOnly.meanScoreTop3,
    "score top3 after": r.after.meanScoreTop3,
    "drop %": r.dropFromRotationPct,
    "quality before": r.before.meanQualityTop3,
    "quality after": r.after.meanQualityTop3,
    "weaker above better": r.weakerAboveBetter,
    "same operator twice": r.sameOperatorTwiceInTop5,
    "close at top": r.shareOfListsCloseAtTop,
  })),
);
