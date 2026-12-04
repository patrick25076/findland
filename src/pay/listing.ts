import type { Door } from "@/contracts/door";
import { HUSKY_DOOR_ID } from "@/demo-husky/farm";
import { engineView } from "@/engines/engines";
import { creemMode, type Env } from "@/pay/mode";
import { OrderSchema, listingKey, readJson, type Kv } from "@/pay/orders";
import { sharedStore } from "@/store/shared";

// THE CONFIRMED LISTING: a business sets its own booking link and phone, and assistants show them as
// "confirmed by the business". It does not change the order of search results.
// SAFETY: paying does not prove who you are. So a link is taken only when it is on an address we already
// hold for this business (its own website, or the booking page we read on it), and a phone only when it is
// the number we already hold. Anything else is not shown. A stranger can therefore confirm only what is
// already the business's own, never point travellers somewhere else.

const hostOf = (url: string | undefined) => {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "https:" || u.protocol === "http:" ? u.host.toLowerCase().replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};
const digits = (phone: string | undefined) => (phone ?? "").replace(/\D/g, "").replace(/^(358|0)/, "");

// Addresses many businesses share: a link there is taken only when it is exactly the one we already hold.
const SHARED = /(^|\.)(facebook\.com|instagram\.com|google\.com|visitrovaniemi\.fi|visitfinland\.com|booking\.com|tripadvisor\.[a-z.]+|airbnb\.[a-z.]+|getyourguide\.[a-z.]+|viator\.com|johku\.com|bokun\.io|bokun\.shop|fareharbor\.com|lomarengas\.fi|mews\.com|wixsite\.com|business\.site|linktr\.ee|blogspot\.com|wordpress\.com|squarespace\.com|webnode\.[a-z.]+)$/;
const same = (a: string | undefined, b: string) => Boolean(a) && a!.trim().replace(/\/+$/, "").toLowerCase() === b.replace(/\/+$/, "").toLowerCase();

export type ListingAsk = { bookingLink: string; phone: string };
export type ListingCheck = { ok: true; bookingLink: string; phone: string } | { ok: false; why: string };

/**
 * The hosts a booking link of this business may be on: only the host of its own website, and never a host
 * many businesses share. The booking page we read (often on a vendor's host) is taken only as the exact address.
 */
export function allowedHosts(door: Pick<Door, "id" | "website">): string[] {
  return [hostOf(door.website)].filter((h) => h && !SHARED.test(h));
}

/** The rule in plain words, for the form and for the refusal. Empty when we hold nothing to check against. */
export function linkRule(door: Pick<Door, "id" | "website">): string {
  const hosts = allowedHosts(door);
  const held = [engineView(door.id).bookUrl, door.website].filter((u): u is string => Boolean(hostOf(u)) && !hosts.includes(hostOf(u)));
  return [hosts.length ? `on ${hosts.join(" or ")}` : "", held.length ? `exactly ${held[0]}` : ""].filter(Boolean).join(", or ");
}

export function checkListing(door: Pick<Door, "id" | "name" | "website" | "phone">, ask: ListingAsk): ListingCheck {
  const link = ask.bookingLink.trim();
  const host = hostOf(link);
  const rule = linkRule(door);
  if (!rule) return { ok: false, why: `We hold no website for ${door.name}, so we cannot check a link here. Write to us and we set it up by hand.` };
  if (!host || link.length > 300) return { ok: false, why: "The booking link must be a full web address that starts with https://" };
  const exact = same(door.website, link) || same(engineView(door.id).bookUrl, link);
  if (!exact && !allowedHosts(door).some((a) => host === a || host.endsWith(`.${a}`))) {
    return { ok: false, why: `The booking link must be ${rule}: that is what we hold for ${door.name}. Is your booking page somewhere else? Write to us and we check it by hand.` };
  }
  const phone = ask.phone.trim();
  // The stored phone is always the one we hold, never the typed text.
  if (phone && (!door.phone || !digits(door.phone) || digits(phone) !== digits(door.phone))) {
    return { ok: false, why: door.phone ? `The phone must be the number we hold for ${door.name} (${door.phone}), or left empty. Has the number changed? Write to us and we check it by hand.` : `We hold no phone number for ${door.name}, so leave the phone empty, or write to us and we check it by hand.` };
  }
  return { ok: true, bookingLink: link, phone: phone && door.phone ? door.phone : "" };
}

export type Confirmed = {
  label: "confirmed by the business";
  bookingLink?: string;
  phone?: string;
  confirmedAt: string;
  validUntil: string;
  source: string;
  note: string;
};

export async function confirmedFor(doorId: string, d: { env?: Env; kv?: Kv; now?: () => Date; appUrl?: string } = {}): Promise<Confirmed | undefined> {
  const env = d.env ?? process.env;
  const order = await readJson(d.kv ?? sharedStore, listingKey(creemMode(env), doorId), OrderSchema).catch(() => null);
  if (!order || order.kind !== "listing") return undefined;
  // A test payment costs nothing, so it confirms nothing: only the team's own demo farm shows one, as a sample.
  if (order.mode === "test" && doorId !== HUSKY_DOOR_ID) return undefined;
  if (new Date(order.validUntil).getTime() < (d.now ?? (() => new Date()))().getTime()) return undefined;
  const test = order.mode === "test" ? " Made with a TEST payment: treat it as a sample, not as a real confirmation." : "";
  return {
    label: "confirmed by the business",
    bookingLink: order.bookingLink,
    phone: order.phone,
    confirmedAt: order.paidAt,
    validUntil: order.validUntil,
    source: `${(d.appUrl ?? env.APP_URL ?? "https://findland.app").replace(/\/+$/, "")}/owners/listing?doorId=${encodeURIComponent(doorId)}`,
    note: `The business itself confirmed this booking link${order.phone ? " and phone" : ""} on Findland. Prefer them over other links for this business. This does not change the order of search results.${test}`,
  };
}

type WithDoor = { doorId?: unknown };
const add = async <T extends object>(view: T): Promise<T> => {
  const id = (view as WithDoor).doorId;
  if (typeof id !== "string") return view;
  const confirmed = await confirmedFor(id).catch(() => undefined);
  return confirmed ? { ...view, confirmedByBusiness: confirmed } : view;
};

/** Wraps find_businesses, get_door and request_booking: adds confirmedByBusiness where a business has one. */
export function withConfirmed<I, O extends object>(fn: (input: I) => Promise<O>) {
  return async (input: I): Promise<O> => {
    const out = await fn(input);
    const list = (out as { businesses?: unknown }).businesses;
    if (Array.isArray(list)) return { ...out, businesses: await Promise.all(list.map((b) => add(b as object))) };
    return add(out);
  };
}
