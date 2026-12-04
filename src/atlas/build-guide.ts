// Writes the kept copy of the Wikivoyage listings: pnpm dlx tsx src/atlas/build-guide.ts
import { writeFile } from "node:fs/promises";
import { WIKIVOYAGE, rovaniemiGuide } from "@/atlas/wikivoyage";

rovaniemiGuide().then(async (g) => {
  if (!g.live) throw new Error("the guide could not be read live");
  await writeFile("data/atlas/rovaniemi.wikivoyage.json", JSON.stringify({ ...WIKIVOYAGE, readAt: g.readAt, listings: g.listings }, null, 1));
  const count = (k: string) => g.listings.filter((l) => l.kind === k).length;
  console.log(`kept ${g.listings.length} listings: see ${count("see")}, do ${count("do")}, eat ${count("eat")}, drink ${count("drink")}`);
  console.log(JSON.stringify(g.listings.filter((l) => l.kind === "eat").slice(0, 3), null, 1));
  console.log(JSON.stringify(g.listings.filter((l) => l.kind === "see").slice(0, 2), null, 1));
  process.exit(0);
});
