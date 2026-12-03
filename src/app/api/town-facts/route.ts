import { connection } from "next/server";
import { auraTownFacts, townLine } from "@/opendata/aura";
import { outdoorSummary } from "@/outdoor/outdoor";

export const maxDuration = 30;

// Read-only. Headline numbers for the town. `aura`: residents, registered companies and hotel nights from Aura,
// each with its source and licence. `outdoor`: public outdoor places from Lipas (information only, not bookable).
export async function GET() {
  await connection();
  const [aura, outdoor] = await Promise.all([auraTownFacts("Rovaniemi"), outdoorSummary("rovaniemi")]);
  return Response.json(
    { town: "Rovaniemi", aura: aura ? { ...aura, line: townLine(aura) } : null, outdoor },
    { headers: { "cache-control": "no-store" } },
  );
}
