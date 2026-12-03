import type { Fact } from "@/contracts/fact";
import { findBusinessIds } from "@/register/business-id";
import { REGISTERED } from "@/register/line";
import { register, type Register, type RegisteredCompany } from "@/register/register";

export { REGISTERED };

const COMPANY_FORMS = new Set([
  "oy", "oyj", "ab", "abp", "ky", "ay", "tmi", "osk", "ry", "rf", "ltd", "inc", "llc", "gmbh", "osakeyhtio",
  "kommandiittiyhtio", "avoin", "yhtio", "osuuskunta", "the",
]);
// Words every business in town shares. A match that rests only on these is no match.
const COMMON = new Set([
  "rovaniemi", "rovaniemen", "lapland", "lappi", "lapin", "finland", "suomi", "suomen", "arctic", "circle",
  "safari", "safaris", "safarit", "tours", "tour", "travel", "group", "service", "services", "palvelut",
  "santa", "claus", "village", "hotel", "hotelli", "restaurant", "ravintola", "north", "northern", "and",
]);

function words(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/t:mi/g, "tmi")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !COMPANY_FORMS.has(w));
}

/**
 * Two names agree when one, written without spaces and company form, is the other or sits inside it,
 * and the shared part is 5+ letters and more than one word every business in town uses ("Lapland", "Safaris").
 */
export function namesAgree(a: string, b: string): boolean {
  const wa = words(a);
  const wb = words(b);
  const ca = wa.join("");
  const cb = wb.join("");
  if (!ca || !cb) return false;
  const [short, long, shortWords] = ca.length <= cb.length ? [ca, cb, wa] : [cb, ca, wb];
  if (short.length < 5 || !long.includes(short)) return false;
  return shortWords.some((w) => !COMMON.has(w)) || shortWords.length >= 2 || short === long;
}

/** The same name once spaces, capitals and the company form are gone: "jpvuokraus" is "JP Vuokraus Oy". */
export function sameName(a: string, b: string): boolean {
  const ca = words(a).join("");
  return ca.length >= 5 && ca === words(b).join("");
}

export function registerEntryUrl(businessId: string): string {
  return `https://tietopalvelu.ytj.fi/yritys/${businessId}`;
}

export type RegisteredCheck = {
  idsOnSite: string[];
  company: RegisteredCompany | null;
  /** Why there is no line, for the batch report. */
  why?: "no business ID" | "not in register" | "not active" | "names differ" | "more than one company" | "register error";
};

function domainName(website: string | undefined): string | undefined {
  if (!website) return undefined;
  try {
    return new URL(website).hostname.replace(/^www\./, "").split(".")[0];
  } catch {
    return undefined;
  }
}

/**
 * Exact lookup only. Business IDs come from the text of the door's own pages; a company counts when it is
 * active and one of its registered names agrees with the door's name, or is the site's domain name.
 * Exactly one such company, or nothing.
 */
export async function checkRegistered(
  door: { name: string; website?: string },
  pageTexts: string[],
  reg: Register = register(),
): Promise<RegisteredCheck> {
  const idsOnSite = [...new Set(pageTexts.flatMap(findBusinessIds))];
  if (idsOnSite.length === 0) return { idsOnSite, company: null, why: "no business ID" };
  const site = domainName(door.website);
  const agreed: RegisteredCompany[] = [];
  let why: RegisteredCheck["why"] = "not in register";
  for (const id of idsOnSite.slice(0, 4)) {
    let company: RegisteredCompany | null;
    try {
      company = await reg.byBusinessId(id);
    } catch {
      return { idsOnSite, company: null, why: "register error" };
    }
    if (!company) continue;
    if (!company.names.some((n) => namesAgree(n, door.name) || (!!site && sameName(n, site)))) {
      why = "names differ";
      continue;
    }
    if (!company.active) {
      why = "not active";
      continue;
    }
    agreed.push(company);
  }
  if (agreed.length === 1) return { idsOnSite, company: agreed[0] };
  // Sister companies on one site: only the one whose legal name is the door's name, letter for letter.
  const exact = agreed.filter((c) => sameName(c.name, door.name));
  if (exact.length === 1) return { idsOnSite, company: exact[0] };
  return { idsOnSite, company: null, why: agreed.length > 1 ? "more than one company" : why };
}

/**
 * The door with its registered-company fact added, when the register confirms one. Called once, when the
 * door is built. Slow or failing register: the door comes back unchanged.
 */
export async function withRegistered<D extends { name: string; website?: string; facts: Fact[] }>(
  door: D,
  pageTexts: string[],
  reg: Register = register(),
): Promise<D> {
  if (door.facts.some((f) => f.about === REGISTERED)) return door;
  try {
    const check = await Promise.race([
      checkRegistered(door, pageTexts, reg),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
    ]);
    if (!check?.company) return door;
    return { ...door, facts: [...door.facts, registeredFact(check.company)] };
  } catch {
    return door;
  }
}

export function registeredFact(company: RegisteredCompany, readAt = new Date().toISOString()): Fact {
  return {
    about: REGISTERED,
    value: `Registered company since ${company.since}, status active. Business ID ${company.businessId}`,
    sourceUrl: registerEntryUrl(company.businessId),
    readAt,
  };
}
