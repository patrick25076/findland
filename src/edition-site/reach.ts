// How an assistant reaches each business on the map: its own booking link, a web form, a call or an email.
import { mergedDoors, townCount } from "@/landing/town-count";
import { placeDoor, readTown } from "@/app/live/town-file";
import { LAPLAND_TOWNS, laplandTown } from "@/lapland/towns";
import { reachOf, type Reach } from "@/town/funnel";

export type ReachDot = { id: string; name: string; x: number; y: number; reach: Reach | null; lat?: number; lng?: number };
export type TownTotal = { key: string; name: string; total: number; centre: [number, number] };
export type TownReach = {
  town: string;
  towns: TownTotal[];
  total: number;
  counts: Record<Reach, number>;
  dots: ReachDot[];
  centre?: [number, number] | null;
};

export const REACH_LABEL: Record<Reach, string> = {
  call: "Phone call",
  form: "Web form",
  email: "Email",
  link: "Online booking",
};

export async function townReach(): Promise<TownReach> {
  const [{ town, dots }, { doors, centre }] = await Promise.all([townCount(), mergedDoors()]);
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  const byId = new Map(
    doors.map((d) => {
      const at = centre ? placeDoor(d, centre) : undefined;
      // A stored business from another Lapland town is counted with that town below, not with this one.
      const away = Boolean(laplandTown(typeof d.town === "string" ? d.town : undefined));
      return [d.id, { reach: reachOf(d) ?? null, name: String(d.name ?? "").slice(0, 60), at, away }];
    }),
  );
  const counts: Record<Reach, number> = { call: 0, form: 0, email: 0, link: 0 };
  const list = dots.filter((d) => !byId.get(d.id)?.away).map((d) => {
    const one = byId.get(d.id);
    const reach = one?.reach ?? null;
    if (reach) counts[reach] += 1;
    const at = one?.at;
    return { id: d.id, name: one?.name ?? "", x: d.x, y: d.y, reach, lat: at && round(at.lat), lng: at && round(at.lng) };
  });
  // The other Lapland towns and resorts with a business file (data/towns/<town>.merged.json), on the same map.
  const seen = new Set(list.map((d) => d.id));
  const towns: TownTotal[] = centre ? [{ key: "rovaniemi", name: town, total: list.length, centre }] : [];
  const others = await Promise.all(LAPLAND_TOWNS.map(async (t) => ({ t, doors: (await readTown(t.key)).doors })));
  for (const { t, doors: here } of others) {
    const at: [number, number] = [t.centre.lat, t.centre.lng];
    let n = 0;
    for (const d of here) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      const reach = reachOf(d) ?? null;
      if (reach) counts[reach] += 1;
      const p = placeDoor(d, at);
      list.push({ id: d.id, name: String(d.name ?? "").slice(0, 60), x: 0.5, y: 0.5, reach, lat: round(p.lat), lng: round(p.lng) });
      n += 1;
    }
    if (n) towns.push({ key: t.key, name: t.name, total: n, centre: at });
  }
  towns.sort((a, b) => (a.key === "rovaniemi" ? -1 : b.key === "rovaniemi" ? 1 : b.total - a.total));
  return { town, towns, total: list.length, counts, dots: list, centre };
}

export function reachSentence(r: TownReach): string {
  const c = r.counts;
  return `<b>${r.total}</b> businesses in ${r.town}, each booked the way it already works: <b>${c.call}</b> by phone call, <b>${c.form}</b> by web form, <b>${c.email}</b> by email, <b>${c.link}</b> through their own booking link.`;
}
