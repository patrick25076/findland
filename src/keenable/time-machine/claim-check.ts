import type { Door } from "@/contracts/door";
import { cleanUrls } from "@/keenable/client";
import { timeMachine, type PageCopy, type TimeMachine } from "@/keenable/time-machine/time-machine";

const OLDER_THAN_DAYS = 30;

export type ContactCheck = {
  contact: string;
  /** May the claim code go here? */
  allowed: boolean;
  /** The older copy that proved it, or the reason it was not checked or was refused. */
  why: string;
};

export type ClaimContacts = { contacts: string[]; checks: ContactCheck[] };

const digits = (s: string) => s.replace(/\D/g, "");

function onCopy(contact: string, text: string): boolean {
  if (contact.includes("@")) return text.toLowerCase().includes(contact.toLowerCase());
  const tail = digits(contact).slice(-8);
  return tail.length >= 6 && digits(text).includes(tail);
}

/**
 * The claim code goes only to a phone or email that was already on the site at least 30 days ago, so a page
 * faked or edited yesterday cannot claim the business. A contact is refused only when an older copy of the page
 * it was read from exists and neither that copy nor an older copy of the home page shows it. When that page has
 * no older copy, the contact is allowed (nothing to compare with).
 */
export async function claimContacts(
  door: Door,
  now = new Date(),
  tm: TimeMachine = timeMachine(),
): Promise<ClaimContacts> {
  const cutoff = new Date(now.getTime() - OLDER_THAN_DAYS * 86_400_000).toISOString();
  const olderCopies = new Map<string, Promise<PageCopy[]>>();
  const older = (url: string) => {
    const [clean] = cleanUrls([url]);
    if (!clean) return Promise.resolve([]);
    if (!olderCopies.has(clean)) olderCopies.set(clean, readOlder(tm, clean, cutoff));
    return olderCopies.get(clean)!;
  };

  const checks: ContactCheck[] = [];
  for (const [about, contact] of [
    ["phone", door.phone],
    ["email", door.email],
  ] as const) {
    if (!contact) continue;
    const page = door.facts.find((f) => f.about === about)?.sourceUrl ?? door.website;
    const own = page ? await older(page) : [];
    if (own.length === 0) {
      checks.push({ contact, allowed: true, why: "no copy of its page older than 30 days to compare with" });
      continue;
    }
    const home = door.website ? await older(door.website) : [];
    const seen = [...own, ...home].find((c) => onCopy(contact, c.text));
    checks.push(
      seen
        ? { contact, allowed: true, why: `on ${seen.url} as of ${seen.acquiredAt}` }
        : { contact, allowed: false, why: `not on ${own[0].url} in copies up to ${own[own.length - 1].acquiredAt}` },
    );
  }
  return { contacts: checks.filter((c) => c.allowed).map((c) => c.contact), checks };
}

// The oldest copy and the newest copy from before the cutoff. Errors count as no copies.
async function readOlder(tm: TimeMachine, url: string, cutoff: string): Promise<PageCopy[]> {
  try {
    const versions = (await tm.versions(url)).filter((v) => v <= cutoff);
    if (versions.length === 0) return [];
    const picks = [...new Set([versions[versions.length - 1], versions[0]])];
    const copies = await Promise.all(picks.map((at) => tm.read([url], at, 20_000)));
    return copies.flat();
  } catch {
    return [];
  }
}
