import type { Door } from "@/contracts/door";

// The honest picture of a town: who can be found, who has no online booking system (the businesses the
// product is for), who already sells online (assistants get that link, nothing is charged), and who has
// claimed their profile and can be booked through us now.
export type TownFunnel = {
  found: number;
  // No online booking system seen on their own site: bookings only by phone, email or a form.
  directOnly: number;
  byWay: { phone: number; email: number; form: number };
  onlineSystem: number;
  // Their site does not say how they take bookings.
  notStated: number;
  claimed: number;
  // Claimed doors that are the team's own demo businesses (id starts with door-demo).
  claimedDemo: number;
};

type Counted = Pick<Door, "id" | "bookingMethod" | "status">;

export function townFunnel(doors: Counted[]): TownFunnel {
  const n = (f: (d: Counted) => boolean) => doors.filter(f).length;
  const byWay = {
    phone: n((d) => d.bookingMethod === "phone"),
    email: n((d) => d.bookingMethod === "email"),
    form: n((d) => d.bookingMethod === "form"),
  };
  return {
    found: doors.length,
    directOnly: byWay.phone + byWay.email + byWay.form,
    byWay,
    onlineSystem: n((d) => d.bookingMethod === "online"),
    notStated: n((d) => d.bookingMethod === "unknown"),
    claimed: n((d) => d.status === "claimed"),
    claimedDemo: n((d) => d.status === "claimed" && d.id.startsWith("door-demo")),
  };
}

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export type FunnelWords = { headline: string; online: string; claimed: string; notStated: string };

export function funnelWords(town: string, f: TownFunnel): FunnelWords {
  const demo =
    f.claimed > 0 && f.claimedDemo === f.claimed
      ? ` (our demo ${s(f.claimed, "business", "businesses")})`
      : f.claimedDemo > 0
        ? ` (${f.claimedDemo} of them our demo ${s(f.claimedDemo, "business", "businesses")})`
        : "";
  return {
    headline:
      `${f.found} ${s(f.found, "business", "businesses")} in ${town} can be found by AI assistants. ` +
      `${f.directOnly} of them only take bookings by phone, email or a form.`,
    online:
      `${f.onlineSystem} already ${s(f.onlineSystem, "sells", "sell")} through an online booking system: ` +
      `assistants get that link and we charge nothing.`,
    claimed:
      `${f.claimed} ${s(f.claimed, "is", "are")} claimed and can be booked through us now${demo}. ` +
      `We never send a request to a business that has not agreed.`,
    notStated: `${f.notStated} do not say on their site how they take bookings.`,
  };
}
