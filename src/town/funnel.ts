import type { Door } from "@/contracts/door";

// The picture of a town in numbers. A business can be booked through an assistant when there is a way to
// reach it: its own online booking system (the assistant gets that link, nothing is charged), a web form,
// a phone number or an email address. The rest are found, with facts and sources, and cannot be reached yet.
export type Reach = "link" | "form" | "call" | "email";

export type TownFunnel = {
  found: number;
  // Reachable one way or another: link + form + call + email.
  bookable: number;
  reach: Record<Reach, number>;
  // Found, but no phone, email, form or booking link on their own site.
  noWayYet: number;
  // No online booking system seen on their own site: bookings only by phone, email or a form.
  directOnly: number;
  byWay: { phone: number; email: number; form: number };
  onlineSystem: number;
  // Their site does not say how they take bookings.
  notStated: number;
};

type Counted = Pick<Door, "bookingMethod" | "phone" | "email" | "status">;

/** The one way a request goes to this business: its online system first, then what its own site says, then what we have. */
export function reachOf(d: Counted): Reach | undefined {
  if (d.status === "off") return undefined;
  if (d.bookingMethod === "online") return "link";
  if (d.bookingMethod === "form") return "form";
  if (d.bookingMethod === "phone" && d.phone) return "call";
  if (d.bookingMethod === "email" && d.email) return "email";
  if (d.phone) return "call";
  if (d.email) return "email";
  return undefined;
}

export function townFunnel(doors: Counted[]): TownFunnel {
  const n = (f: (d: Counted) => boolean) => doors.filter(f).length;
  const reach: Record<Reach, number> = { link: 0, form: 0, call: 0, email: 0 };
  for (const d of doors) {
    const r = reachOf(d);
    if (r) reach[r] += 1;
  }
  const bookable = reach.link + reach.form + reach.call + reach.email;
  const byWay = {
    phone: n((d) => d.bookingMethod === "phone"),
    email: n((d) => d.bookingMethod === "email"),
    form: n((d) => d.bookingMethod === "form"),
  };
  return {
    found: doors.length,
    bookable,
    reach,
    noWayYet: doors.length - bookable,
    directOnly: byWay.phone + byWay.email + byWay.form,
    byWay,
    onlineSystem: n((d) => d.bookingMethod === "online"),
    notStated: n((d) => d.bookingMethod === "unknown"),
  };
}

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export type FunnelWords = { headline: string; reach: string; found: string };

export function funnelWords(town: string, f: TownFunnel): FunnelWords {
  return {
    headline: `${f.bookable} ${s(f.bookable, "business", "businesses")} in ${town} can be booked through AI assistants.`,
    reach:
      `${f.reach.call} by call, ${f.reach.form} by web form, ${f.reach.email} by email, ` +
      `${f.reach.link} through their own online booking link.`,
    found:
      `${f.found} found in all. ${f.directOnly} say on their own site that they take bookings only by phone, email or a form.`,
  };
}
