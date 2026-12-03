import type { Door } from "@/contracts/door";
import { reachWords } from "@/outreach/words";
import { chooseChannel } from "@/owner-channel/router/choose-channel";

// The picture of a town in numbers, by the one rule the tools and the map use (`reachWords`, built on
// `chooseChannel`): a business can be booked when a request can go out (call, web form, or a confirm link to an
// owner who claimed it) or when it has its own online booking link, which the assistant is handed and we send
// nothing. Email only is counted on its own: sending by email is not built.
export type TownFunnel = {
  found: number;
  // The green dots: call + form + confirmLink + link.
  bookable: number;
  reach: {
    call: number;
    form: number;
    // A claimed business whose owner chose the confirm link.
    confirmLink: number;
    // Its own online booking system: the assistant gets that link.
    link: number;
  };
  // Unclaimed, an email address found, no phone or web form: not bookable until email is built.
  emailOnly: number;
  // Reachable, but not bookable now: free bookings used up, wallet empty or switched off by the owner.
  held: number;
  // No phone, web form, email or booking link found.
  noWayYet: number;
  // What their own site says about bookings.
  directOnly: number;
  byWay: { phone: number; email: number; form: number };
  onlineSystem: number;
  notStated: number;
};

// Kept for the pages that colour a dot or a chip by how a business is reached (site map, owners search).
// The count of bookable businesses does not use it: that is `townFunnel` below.
export type Reach = "link" | "form" | "call" | "email";
type Reached = Pick<Door, "bookingMethod" | "phone" | "email" | "status">;
export function reachOf(d: Reached): Reach | undefined {
  if (d.status === "off") return undefined;
  if (d.bookingMethod === "online") return "link";
  if (d.bookingMethod === "form") return "form";
  if (d.bookingMethod === "phone" && d.phone) return "call";
  if (d.bookingMethod === "email" && d.email) return "email";
  if (d.phone) return "call";
  if (d.email) return "email";
  return undefined;
}

export function townFunnel(doors: Door[]): TownFunnel {
  const n = (f: (d: Door) => boolean) => doors.filter(f).length;
  const reach = { call: 0, form: 0, confirmLink: 0, link: 0 };
  let emailOnly = 0;
  let held = 0;
  let noWayYet = 0;
  for (const d of doors) {
    const choice = chooseChannel(d);
    if (reachWords(d).bookable) {
      if (choice.way === "call") reach.call += 1;
      else if (choice.way === "form") reach.form += 1;
      else if (choice.way === "link") reach.confirmLink += 1;
      else reach.link += 1;
    } else if (choice.way !== "none" || d.status === "off" || d.status === "paused") held += 1;
    else if (d.email && d.status === "unclaimed") emailOnly += 1;
    else noWayYet += 1;
  }
  const byWay = {
    phone: n((d) => d.bookingMethod === "phone"),
    email: n((d) => d.bookingMethod === "email"),
    form: n((d) => d.bookingMethod === "form"),
  };
  return {
    found: doors.length,
    bookable: reach.call + reach.form + reach.confirmLink + reach.link,
    reach,
    emailOnly,
    held,
    noWayYet,
    directOnly: byWay.phone + byWay.email + byWay.form,
    byWay,
    onlineSystem: n((d) => d.bookingMethod === "online"),
    notStated: n((d) => d.bookingMethod === "unknown"),
  };
}

const s = (n: number, one: string, many: string) => (n === 1 ? one : many);

export type FunnelWords = { headline: string; reach: string; email: string; found: string };

export function funnelWords(town: string, f: TownFunnel): FunnelWords {
  const confirm = f.reach.confirmLink > 0 ? `, ${f.reach.confirmLink} by a confirm link to the owner` : "";
  return {
    headline: `${f.bookable} ${s(f.bookable, "business", "businesses")} in ${town} can be booked through AI assistants.`,
    reach: `${f.reach.call} by call, ${f.reach.form} by web form${confirm}, ${f.reach.link} through their own online booking link.`,
    email: `${f.emailOnly} more by email, coming.`,
    found: `${f.found} found in all.`,
  };
}
