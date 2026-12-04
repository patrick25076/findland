import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

// ADDRESSES OUR SERVER MAY OPEN. Any address that came from a web page, a store record or a caller goes
// through here before our server (or a browser we start) opens it. Rules:
// - http and https only, standard ports only, no name and password inside the address
// - never a private, loopback, link local or cloud metadata address, also when a public name points at one
// - a redirect is followed by hand, at most 3 times, and each hop passes the same rules
// - when the caller gives an allow list, the host must be on it (a host we already hold for a known business)

export type UrlRules = {
  /** Hosts we hold for this business. A sub-domain of a held host is fine. Missing: any public host. */
  allowHosts?: string[];
};

const BLOCKED_NAMES = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|test|invalid|example|onion)$/i;

function v4Private(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51) ||
    (a === 203 && b === 0) ||
    a >= 224
  );
}

function v6Private(raw: string): boolean {
  const ip = raw.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (ip === "::" || ip === "::1") return true;
  // An IPv4 address written inside an IPv6 one: judge the IPv4 part.
  const dotted = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return v4Private(dotted[1]);
  const mapped = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mapped) {
    const hi = parseInt(mapped[1], 16);
    const lo = parseInt(mapped[2], 16);
    return v4Private(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  const first = parseInt(ip.split(":")[0] || "0", 16);
  return (
    (first & 0xfe00) === 0xfc00 || // fc00::/7 private
    (first & 0xffc0) === 0xfe80 || // fe80::/10 link local
    (first & 0xff00) === 0xff00 || // multicast
    first === 0x64 || // 64:ff9b::/96 points at IPv4
    first === 0x2002 || // 6to4 points at IPv4
    (first === 0x2001 && /^2001:(0?db8|0{0,4}):/.test(ip)) // documentation and Teredo
  );
}

/** True for an address no outside request may reach: private, loopback, link local, metadata, multicast. */
export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip.replace(/^\[|\]$/g, ""));
  if (kind === 4) return v4Private(ip);
  if (kind === 6) return v6Private(ip);
  return true;
}

const hostAllowed = (host: string, allow: string[]) =>
  allow.some((a) => {
    const held = a.toLowerCase().replace(/^www\./, "");
    const h = host.replace(/^www\./, "");
    return held.length > 3 && (h === held || h.endsWith(`.${held}`));
  });

/** The host of an address we hold, for an allow list. Null when it is not a web address. */
export function hostOf(url: string | undefined | null): string | null {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "http:" || u.protocol === "https:" ? u.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Why this address may not be opened, or null when it may. Looks at the text only, no network. */
export function urlProblem(raw: string, rules: UrlRules = {}): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "not a web address";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return `only http and https are opened, not ${u.protocol}`;
  if (u.username || u.password) return "an address with a name or password in it is not opened";
  if (u.port && u.port !== "80" && u.port !== "443") return `port ${u.port} is not opened`;
  // The URL parser has already turned 2130706433, 0x7f.1 and 017700000001 into 127.0.0.1.
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (isIP(host.replace(/^\[|\]$/g, ""))) {
    if (isPrivateAddress(host)) return "a private or local address is not opened";
  } else {
    if (!host.includes(".") || BLOCKED_NAMES.test(host)) return "a local name is not opened";
  }
  if (rules.allowHosts && !hostAllowed(host, rules.allowHosts)) return `${host} is not an address we hold for this business`;
  return null;
}

export type SafeFetchDeps = {
  fetch?: typeof fetch;
  /** Every address the name points at. */
  resolve?: (host: string) => Promise<string[]>;
};

const realResolve = async (host: string) => (await dnsLookup(host, { all: true, verbatim: true })).map((a) => a.address);

export class UnsafeUrlError extends Error {}

/**
 * fetch for an address that did not come from our own code. Throws UnsafeUrlError before any request when
 * the address, the addresses its name points at, or any redirect on the way breaks the rules above.
 * One limit to know: the name is looked up again by fetch itself, so a name that changes its answer within
 * the same second could still slip through. Vercel functions hold no private network, so the gain is small.
 */
export async function safeFetch(raw: string, init: RequestInit = {}, rules: UrlRules = {}, deps: SafeFetchDeps = {}): Promise<Response> {
  const doFetch = deps.fetch ?? fetch;
  const resolve = deps.resolve ?? realResolve;
  let url = raw;
  for (let hop = 0; hop <= 3; hop++) {
    const bad = urlProblem(url, rules);
    if (bad) throw new UnsafeUrlError(bad);
    const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
    if (!isIP(host)) {
      const addresses = await resolve(host).catch(() => [] as string[]);
      if (addresses.length === 0) throw new UnsafeUrlError("the name does not point anywhere");
      if (addresses.some(isPrivateAddress)) throw new UnsafeUrlError("the name points at a private or local address");
    }
    const res = await doFetch(url, { ...init, redirect: "manual" });
    if (res.status < 300 || res.status >= 400 || res.status === 304) return res;
    const next = res.headers.get("location");
    if (!next) return res;
    url = new URL(next, url).toString();
  }
  throw new UnsafeUrlError("too many redirects");
}
