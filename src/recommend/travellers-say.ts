import type { TravellersSay } from "@/recommend/candidates";
import intel from "../../data/towns/rovaniemi.intel.json";

// What travellers say about a business, from intel1's file (public pages, our own wording, sources linked).
// Only counts are read here: how many things are praised, how many are warned about, and from how many
// separate sites. A business with no praise and no warning gives nothing: the part is then left out of the score.

type IntelBusiness = { doorId?: string; name: string; sourceCount: number; newest?: string; praise: string[]; warnings: string[] };
type IntelTip = { id: string; sources: { url: string; readAt?: string }[] };
const file = intel as unknown as { builtAt: string; businesses: IntelBusiness[]; tips: IntelTip[] };

const byDoor = new Map(file.businesses.flatMap((b) => (b.doorId ? [[b.doorId, b] as const] : [])));
const tipById = new Map(file.tips.map((t) => [t.id, t]));

export const travellersSay: TravellersSay = (doorId) => {
  const b = byDoor.get(doorId);
  if (!b) return undefined;
  const good = b.praise.length;
  const bad = b.warnings.length;
  if (good + bad === 0) return undefined;
  const urls = [...b.praise, ...b.warnings].flatMap((id) => tipById.get(id)?.sources.map((s) => s.url) ?? []);
  const sourceUrls = [...new Set(urls)].slice(0, 3);
  const things = (n: number) => `${n} thing${n === 1 ? "" : "s"}`;
  return {
    goodShare: good / (good + bad),
    sources: b.sourceCount,
    line:
      `Travellers praise ${things(good)} and warn about ${things(bad)}, across ${b.sourceCount} separate site${b.sourceCount === 1 ? "" : "s"}${b.newest ? ` (newest ${b.newest})` : ""}. ` +
      `Opinions, not checked facts: call local_tips with this business for what they say.`,
    sourceUrls,
    readAt: file.builtAt,
  };
};
