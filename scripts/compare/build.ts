// Build the compare tables for one town with Keenable SELECT and store them in the shared store.
// Run: pnpm dlx tsx --env-file-if-exists=.env.local scripts/compare/build.ts [kind words] [--force] [--dry]
// A table younger than one hour is kept, unless --force. --dry prints the table and stores nothing.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { Keenable } from "keenable";
import { buildTable, type KnownBusiness } from "@/compare/build-table";
import { COMPARE_KINDS, COMPARE_TOWN, type CompareKind } from "@/compare/kinds";
import { readTable, writeTable } from "@/compare/table-store";

const HOUR_MS = 3600_000;
const args = process.argv.slice(2);
const force = args.includes("--force");
const dry = args.includes("--dry");
const words = args.filter((a) => !a.startsWith("--")).join(" ");
const APP = process.env.APP_URL ?? "https://findland.app";

type FileDoor = { id: string; name: string; kind?: string; website?: string; facts: { sourceUrl: string }[] };

// Our own demo businesses have a page each on the app.
const DEMO: Record<string, KnownBusiness[]> = {
  "northern lights tour": [
    { doorId: "door-demo-aurora", name: "Kuura Aurora Tours (Findland demo business)", pages: [`${APP}/kuura-aurora-tours`] },
  ],
  "husky safari": [
    { doorId: "door-demo-business", name: "Koski Plumbing (Findland demo business)", pages: [`${APP}/demo-business`] },
  ],
};

function knownFor(kind: CompareKind): KnownBusiness[] {
  const file = JSON.parse(readFileSync(`data/towns/${COMPARE_TOWN.toLowerCase()}.json`, "utf8")) as { doors: FileDoor[] };
  const out: KnownBusiness[] = [...(DEMO[kind.kind] ?? [])];
  for (const d of file.doors) {
    const urls = [...new Set(d.facts.map((f) => f.sourceUrl))];
    const sameKind = d.kind === kind.kind;
    const pages = urls.filter((u) => kind.match.test(u) || (sameKind && new URL(u).pathname.length <= 1));
    if (sameKind && pages.length === 0 && d.website) pages.push(d.website);
    // A door with no page of this kind is still listed, so a page found by search on its site gets its door id.
    out.push({ doorId: d.id, name: d.name, website: d.website, pages: pages.slice(0, 4) });
  }
  return out;
}

// The organization's Keenable balance in USD, to print what a build cost. Other work on the same key moves it too.
async function balance(): Promise<number | null> {
  try {
    const b = await new Keenable({ clientSource: "findland", timeoutMs: 10_000 }).billing();
    return b.account ? Number(b.account.balance.available.amount) : null;
  } catch {
    return null;
  }
}

async function main() {
  const before = await balance();
  const kinds = words ? COMPARE_KINDS.filter((k) => k.match.test(words)) : COMPARE_KINDS;
  const lines: string[] = [];
  for (const kind of kinds) {
    const old = dry ? null : await readTable(COMPARE_TOWN, kind.kind);
    if (old && !force && Date.now() - Date.parse(old.builtAt) < HOUR_MS) {
      lines.push(`${kind.kind}: kept, built ${old.builtAt}, ${old.rows.length} businesses (younger than one hour)`);
      continue;
    }
    try {
      const known = knownFor(kind);
      const table = await buildTable(kind, COMPARE_TOWN, known);
      if (!dry) {
        mkdirSync("data/compare", { recursive: true });
        writeFileSync(`data/compare/${kind.kind.replace(/\s+/g, "-")}.json`, JSON.stringify(table, null, 2));
        await writeTable(table);
      }
      const priced = table.rows.filter((r) => r.priceAdultEur !== undefined).length;
      lines.push(
        `${kind.kind}: ${table.rows.length} businesses (${priced} with a price, ${table.rows.filter((r) => r.doorId).length} are our doors), ` +
          `${table.extractedRows} extracted rows from ${table.pagesRead} pages, ${table.buildSeconds}s, result set ${table.resultSetId}${dry ? " (not stored)" : ""}`,
      );
    } catch (e) {
      lines.push(`${kind.kind}: FAILED ${(e as Error).message.slice(0, 300)}`);
    }
    console.log(lines[lines.length - 1]);
  }
  console.log("\n" + lines.join("\n"));
  const after = await balance();
  if (before !== null && after !== null) {
    console.log(`Keenable balance ${before.toFixed(3)} -> ${after.toFixed(3)} USD: this run cost ${(before - after).toFixed(3)} USD`);
  }
}

main().then(() => process.exit(0));
