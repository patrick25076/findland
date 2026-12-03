import type { Door } from "@/contracts/door";

export type Way = "link" | "call" | "form" | "none";

export type ChannelChoice = {
  way: Way;
  reason: string;
  // Set only when the business already has its own online booking: the assistant gets this, we send nothing.
  bookingLink?: { url: string; sourceUrl: string };
};

// formOn here wins over the door's own formOn switch. Leave it out to use the door's.
export type ChooseOptions = { formOn?: boolean };

function pageOf(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname.replace(/\/+$/, "");
  } catch {
    return url;
  }
}

function where(door: Door, about: string): string {
  const fact = door.facts.find((f) => f.about === about);
  return fact ? ` on ${pageOf(fact.sourceUrl)}` : "";
}

// Email is found for many businesses, but sending a request by email is not built yet.
const EMAIL_NOT_BUILT = "sending a request by email is not built yet";

function online(door: Door): ChannelChoice {
  const sourceUrl = door.facts.find((f) => f.about === "bookingMethod")?.sourceUrl ?? door.website;
  return {
    way: "none",
    reason: `already bookable online${where(door, "bookingMethod")}: nothing sent, nothing charged`,
    bookingLink: sourceUrl ? { url: sourceUrl, sourceUrl } : undefined,
  };
}

// A business nobody has claimed: the way is picked from what was found on its own site.
function chooseUnclaimed(door: Door): ChannelChoice {
  if (door.bookingMethod === "online") return online(door);
  const call = door.phone ? `phone found${where(door, "phone")}` : undefined;
  const form = door.bookingMethod === "form" ? `web form found${where(door, "bookingMethod")}` : undefined;
  const email = door.email ? `email found${where(door, "email")}, ${EMAIL_NOT_BUILT}` : undefined;

  if (form && !call) return { way: "form", reason: `${form}, no phone found${email ? `, ${email}` : ""}` };
  if (door.bookingMethod === "email" && email) {
    if (call) return { way: "call", reason: `the business takes bookings by email: ${email}. ${call}, so the request goes by call` };
    return { way: "none", reason: `the business takes bookings by email: ${email}. No phone or web form was found, so nothing is sent` };
  }
  if (form && door.bookingMethod === "form") return { way: "form", reason: `${form}, the business takes requests by its form` };
  if (call) return { way: "call", reason: `${call}${door.bookingMethod === "phone" ? ", the business takes bookings by phone" : ""}` };
  if (email) return { way: "none", reason: `${email}. No phone or web form was found, so nothing is sent` };
  return { way: "none", reason: "no phone, web form or email was found for this business" };
}

export function chooseChannel(door: Door, opts: ChooseOptions = {}): ChannelChoice {
  if (door.status === "unclaimed") return chooseUnclaimed(door);
  if (door.status !== "claimed") {
    return { way: "none", reason: `information only: the door is ${door.status}` };
  }

  if (door.bookingMethod === "online") return online(door);

  const phoneNote = door.phone ? `phone found${where(door, "phone")}` : "no phone found";

  if (door.reachBy === "call") return { way: "call", reason: `${phoneNote}, owner chose call` };

  if (door.bookingMethod === "form" && !door.phone && !door.email && (opts.formOn ?? door.formOn)) {
    return {
      way: "form",
      reason: `web form found${where(door, "bookingMethod")}, no phone or email found, owner switched the form on`,
    };
  }

  if (door.reachBy === "link") return { way: "link", reason: `${phoneNote}, owner chose link` };

  if (door.bookingMethod === "phone" && door.phone) {
    return { way: "call", reason: `${phoneNote}, the business takes bookings by phone` };
  }

  return { way: "link", reason: `${phoneNote}, owner made no choice: confirm page is the default` };
}

export function reachLine(door: Door, opts: ChooseOptions = {}): string {
  const { way } = chooseChannel(door, opts);
  if (way !== "none") return `Requests reach this business by: ${way}`;
  if (door.bookingMethod === "online" && door.status !== "off" && door.status !== "paused") return "Already bookable online: we send nothing";
  return "Information only: no requests are sent";
}
