// How an assistant reaches each business on the map: its own booking link, a web form, a call or an email.
import { mergedDoors, townCount } from "@/landing/town-count";
import { reachOf, type Reach } from "@/town/funnel";

export type ReachDot = { id: string; x: number; y: number; reach: Reach | null };
export type TownReach = { town: string; total: number; counts: Record<Reach, number>; dots: ReachDot[] };

export const REACH_LABEL: Record<Reach, string> = {
  call: "Phone call",
  form: "Web form",
  email: "Email",
  link: "Online booking",
};

export async function townReach(): Promise<TownReach> {
  const [{ town, total, dots }, { doors }] = await Promise.all([townCount(), mergedDoors()]);
  const byId = new Map(doors.map((d) => [d.id, reachOf(d) ?? null]));
  const counts: Record<Reach, number> = { call: 0, form: 0, email: 0, link: 0 };
  const list = dots.map((d) => {
    const reach = byId.get(d.id) ?? null;
    if (reach) counts[reach] += 1;
    return { id: d.id, x: d.x, y: d.y, reach };
  });
  return { town, total, counts, dots: list };
}

export function reachSentence(r: TownReach): string {
  const c = r.counts;
  return `<b>${r.total}</b> businesses in ${r.town}, each booked the way it already works: <b>${c.call}</b> by phone call, <b>${c.form}</b> by web form, <b>${c.email}</b> by email, <b>${c.link}</b> through their own booking link.`;
}
