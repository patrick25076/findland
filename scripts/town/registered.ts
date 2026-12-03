// Add the "registered company" fact to the doors of a town file, from the Finnish company register (PRH).
// Run: pnpm dlx tsx --env-file-if-exists=.env.local scripts/town/registered.ts rovaniemi [--again] [--dry]
// A door that already has the fact is not looked up again (--again does).
import { readFileSync, writeFileSync } from "node:fs";
import { Keenable } from "keenable";
import { cleanUrls } from "@/keenable/client";
import { REGISTERED, checkRegistered, registeredFact, type RegisteredCheck } from "@/register/registered-fact";
import { TownSchema, type TownDoor } from "@/town/town";

const args = process.argv.slice(2);
const slug = (args.find((a) => !a.startsWith("--")) ?? "rovaniemi").toLowerCase();
const again = args.includes("--again");
const dry = args.includes("--dry");
const path = `data/towns/${slug}.json`;

const keenable = new Keenable({ clientSource: "findland", timeoutMs: 30_000, maxRetries: 1 });

function host(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

/** The door's own pages that Keenable read when the door was built: its site and every fact's source. */
function pagesOf(door: TownDoor): string[] {
  if (!door.website) return [];
  const own = host(door.website);
  const urls = [door.website, ...door.facts.filter((f) => f.about !== "logo" && f.about !== "image").map((f) => f.sourceUrl)];
  return cleanUrls(urls.filter((u) => host(u) === own)).slice(0, 8);
}

async function textsOf(door: TownDoor): Promise<string[]> {
  const urls = pagesOf(door);
  if (urls.length === 0) return [];
  const started = performance.now();
  try {
    const res = await keenable.fetch(urls, { maxChars: 60_000 });
    console.log(`[keenable] fetch ${urls.length} pages ${Math.round(performance.now() - started)}ms ok`);
    return res.results.filter((p) => !p.error && p.content).map((p) => p.content as string);
  } catch (err) {
    console.log(`[keenable] fetch ${urls.length} pages ${Math.round(performance.now() - started)}ms error ${(err as Error).message}`);
    return [];
  }
}

async function main() {
  const town = TownSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  const rows: { door: TownDoor; check: RegisteredCheck }[] = [];
  let kept = 0;
  let next = 0;
  async function worker() {
    while (next < town.doors.length) {
      const door = town.doors[next++];
      if (!again && door.facts.some((f) => f.about === REGISTERED)) {
        kept++;
        continue;
      }
      const check = await checkRegistered(door, await textsOf(door));
      door.facts = door.facts.filter((f) => f.about !== REGISTERED);
      if (check.company) door.facts.push(registeredFact(check.company));
      rows.push({ door, check });
    }
  }
  await Promise.all([worker(), worker(), worker()]);

  if (!dry) writeFileSync(path, JSON.stringify(TownSchema.parse(town), null, 2) + "\n");

  const withId = rows.filter((r) => r.check.idsOnSite.length > 0);
  const matched = rows.filter((r) => r.check.company);
  console.log(`\n${dry ? "Dry run, nothing written" : `Wrote ${path}`}`);
  console.log(`doors:                         ${town.doors.length}${kept ? ` (${kept} already had the line, not looked up)` : ""}`);
  console.log(`with a business ID on the site: ${withId.length}`);
  console.log(`matched in the register:        ${matched.length}`);
  const whys = new Map<string, number>();
  for (const r of withId) if (r.check.why) whys.set(r.check.why, (whys.get(r.check.why) ?? 0) + 1);
  for (const [why, n] of whys) console.log(`  no line, ${why}: ${n}`);
  console.log("\nMatched:");
  for (const r of matched) {
    const c = r.check.company!;
    console.log(`  ${r.door.name} -> ${c.name}, since ${c.since}, ${c.businessId}, https://tietopalvelu.ytj.fi/yritys/${c.businessId}`);
  }
  console.log("\nBusiness ID found, no line:");
  for (const r of withId.filter((x) => !x.check.company)) {
    console.log(`  ${r.door.name} (${r.door.website}): ${r.check.idsOnSite.join(", ")} -> ${r.check.why}`);
  }
}

main();
