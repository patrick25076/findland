// Fills the board for some seconds, then times the five visitor profiles once each, in this process:
// pnpm dlx tsx src/atlas/try-board.ts <seconds of reading> <folder for the answers>
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { readBoard, refreshBoard } from "@/atlas/board";
import { finnish } from "@/atlas/net";
import { boardWanted, planWeekend } from "@/atlas/plan";
import { PROFILES } from "@/atlas/try-profiles";

async function main() {
  const seconds = Number(process.argv[2] ?? 60);
  const folder = process.argv[3];
  const today = finnish(Date.now()).date;
  const wanted = boardWanted(today);
  if (seconds > 0) console.log(JSON.stringify(await refreshBoard(wanted, { budgetMs: seconds * 1000 })));
  const board = await readBoard();
  const tours = Object.values(board?.tours ?? {});
  console.log(`board: ${tours.filter((t) => !t.failed).length} of ${wanted.length} tours read, ${tours.filter((t) => t.failed).length} failed, ${JSON.stringify(board ?? {}).length} bytes`);
  // The first plan also reads weather, the guide and the outlook: a warm-up so the five runs are alike.
  await planWeekend(PROFILES[4], { later: () => {} });
  for (const [i, input] of PROFILES.entries()) {
    const t0 = Date.now();
    const out = await planWeekend(input, { later: () => {} });
    const ms = Date.now() - t0;
    if ("error" in out) {
      console.log(`profile ${i + 1}: ${out.error}`);
      continue;
    }
    const paid = out.days.flatMap((d) => d.lines.filter((l) => l.doorId && l.pricePerPersonEur).map((l) => `${d.date} ${l.when} ${l.availability.status} ${l.with}: ${l.what.slice(0, 40)} (${l.pricePerPersonEur})`));
    const free = out.days.flatMap((d) => d.lines.filter((l) => l.opening || l.travel).map((l) => `${d.date} ${l.when} ${l.type} ${l.what.slice(0, 28)} :: ${(l.opening?.line ?? "").slice(0, 60)} :: ${(l.travel?.line ?? "").slice(0, 170)}${l.notes[0]?.startsWith("Tight") ? ` :: ${l.notes[0]}` : ""}`));
    console.log(`profile ${i + 1}: ${ms} ms\n   ${[...paid, ...free].join("\n   ")}`);
    if (folder) await writeFile(path.join(folder, `profile${i + 1}.json`), JSON.stringify({ input, firstMs: ms, out }, null, 1));
  }
}

main().then(() => process.exit(0));
