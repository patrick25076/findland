import { connection } from "next/server";
import { mergedDoors } from "@/landing/town-count";
import { auraTownFacts, townLine } from "@/opendata/aura";
import { outdoorSummary } from "@/outdoor/outdoor";
import { funnelWords, townFunnel } from "@/town/funnel";

export const maxDuration = 30;

// Read-only. Headline numbers for the town. `aura`: residents, registered companies and hotel nights from Aura,
// each with its source and licence. `outdoor`: public outdoor places from Lipas (information only, not bookable).
// `funnel`: businesses found, how many take bookings only by phone, email or a form, how many already sell
// through an online system, how many are claimed and bookable now. `words` are the same numbers as sentences.
export async function GET() {
  await connection();
  const [aura, outdoor, merged] = await Promise.all([auraTownFacts("Rovaniemi"), outdoorSummary("rovaniemi"), mergedDoors()]);
  const funnel = townFunnel(merged.doors);
  return Response.json(
    {
      town: "Rovaniemi",
      aura: aura ? { ...aura, line: townLine(aura) } : null,
      outdoor,
      funnel: { ...funnel, words: funnelWords(merged.town, funnel) },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
