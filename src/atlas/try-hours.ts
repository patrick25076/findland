// Prints what the hours reader makes of every hours text we hold: pnpm dlx tsx src/atlas/try-hours.ts
import osmFile from "../../data/osm/rovaniemi-osm-2026-12-03.json";
import kept from "../../data/atlas/rovaniemi.wikivoyage.json";
import { hoursOn, osmHours, spansText } from "@/atlas/hours";

const show = (text: string) =>
  ["2026-12-05", "2026-12-06", "2026-12-07"]
    .map((d) => {
      const h = hoursOn(text, d);
      return h === null ? "?" : h.state === "open" ? spansText(h.spans) : h.state === "closed" ? `closed (${h.why})` : h.state;
    })
    .join(" | ");

let read = 0;
let total = 0;
for (const l of (kept as unknown as { listings: { kind: string; name: string; hours?: string; lat?: number; lng?: number }[] }).listings) {
  if (!["see", "do", "eat"].includes(l.kind)) continue;
  const osm = osmHours(l.name, l);
  if (l.hours) {
    total++;
    if (hoursOn(l.hours, "2026-12-05") !== null) read++;
    console.log(`guide ${l.name.slice(0, 26)} :: ${l.hours.slice(0, 70)} => ${show(l.hours)}`);
  }
  if (osm) console.log(`   osm "${osm.name}" :: ${osm.text} => ${show(osm.text)}`);
}
console.log(`guide hours read: ${read} of ${total}`);
const tags = (osmFile as unknown as { elements: { tags?: Record<string, string> }[] }).elements.map((e) => e.tags?.opening_hours).filter((x): x is string => Boolean(x));
console.log(`osm hours read: ${tags.filter((t) => hoursOn(t, "2026-12-05") !== null).length} of ${tags.length}`);
for (const t of tags.filter((t) => hoursOn(t, "2026-12-05") === null)) console.log("   not read:", t);
