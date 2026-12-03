// How an assistant reaches each business on the map: its own booking link, a web form, a call or an email.
import { mergedDoors, townCount } from "@/landing/town-count";
import { placeDoor } from "@/app/live/town-file";
import { reachOf, type Reach } from "@/town/funnel";

export type ReachDot = { id: string; name: string; x: number; y: number; reach: Reach | null; lat?: number; lng?: number };
export type TownReach = {
  town: string;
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
  const [{ town, total, dots }, { doors, centre }] = await Promise.all([townCount(), mergedDoors()]);
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  const byId = new Map(
    doors.map((d) => {
      const at = centre ? placeDoor(d, centre) : undefined;
      return [d.id, { reach: reachOf(d) ?? null, name: String(d.name ?? "").slice(0, 60), at }];
    }),
  );
  const counts: Record<Reach, number> = { call: 0, form: 0, email: 0, link: 0 };
  const list = dots.map((d) => {
    const one = byId.get(d.id);
    const reach = one?.reach ?? null;
    if (reach) counts[reach] += 1;
    const at = one?.at;
    return { id: d.id, name: one?.name ?? "", x: d.x, y: d.y, reach, lat: at && round(at.lat), lng: at && round(at.lng) };
  });
  return { town, total, counts, dots: list, centre };
}

export function reachSentence(r: TownReach): string {
  const c = r.counts;
  return `<b>${r.total}</b> businesses in ${r.town}, each booked the way it already works: <b>${c.call}</b> by phone call, <b>${c.form}</b> by web form, <b>${c.email}</b> by email, <b>${c.link}</b> through their own booking link.`;
}
