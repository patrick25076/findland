import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import type { Door } from "@/contracts/door";

// Who may claim a door. Demo doors (ours, id starts with door-demo) open with one press.
// Every other door was built from a real business's site: it needs the code we sent to the phone or
// email found on that site. Tests and scripts get no way around this, so they can claim demo doors only.

export const DEMO_DOOR_PREFIX = "door-demo";
export const CODE_MINUTES = 15;
const MAX_TRIES = 5;

export const isDemoDoorId = (doorId: string) => doorId.startsWith(DEMO_DOOR_PREFIX);

export type CodeBook = {
  getCached(key: string): Promise<string | null>;
  setCached(key: string, value: string, seconds: number): Promise<void>;
};

export type ClaimDecision = { ok: true; by: "demo" | "code" } | { ok: false; reason: string };

type Issued = { hash: string; tries: number; until: number };

const key = (doorId: string) => `claim-code:${doorId}`;
const hashOf = (doorId: string, code: string) => createHash("sha256").update(`${doorId}:${code.trim()}`).digest("hex");
const secondsLeft = (until: number) => Math.max(1, Math.ceil((until - Date.now()) / 1000));

/** The ownership code step, part 1: a code for the contact on the business's own site. The caller sends it there, nowhere else. */
export async function issueOwnershipCode(door: Door, codes: CodeBook): Promise<{ code: string; sendTo: string }> {
  if (isDemoDoorId(door.id)) throw new Error("demo doors need no code");
  const sendTo = door.phone ?? door.email;
  if (!sendTo) throw new Error(`${door.name} has no phone or email on its site: a person must check the owner`);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const issued: Issued = { hash: hashOf(door.id, code), tries: 0, until: Date.now() + CODE_MINUTES * 60_000 };
  await codes.setCached(key(door.id), JSON.stringify(issued), CODE_MINUTES * 60);
  return { code, sendTo };
}

/** Part 2, and the only way a door becomes claimed. `automated` is set by tests and scripts. */
export async function mayClaim(
  door: Pick<Door, "id" | "name">,
  given: { code?: string; automated?: boolean },
  codes: CodeBook,
): Promise<ClaimDecision> {
  if (isDemoDoorId(door.id)) return { ok: true, by: "demo" };
  if (given.automated) {
    return { ok: false, reason: `Automated runs may only claim doors whose id starts with ${DEMO_DOOR_PREFIX}.` };
  }
  const raw = await codes.getCached(key(door.id));
  const issued = raw ? (JSON.parse(raw) as Issued) : null;
  if (!issued || issued.until < Date.now()) {
    return { ok: false, reason: `No code is open for ${door.name}. Only its owner can claim it, with a code sent to the phone or email on its own site.` };
  }
  if (issued.tries >= MAX_TRIES) return { ok: false, reason: "Too many wrong codes. Ask for a new one." };
  const want = Buffer.from(issued.hash, "hex");
  const got = Buffer.from(hashOf(door.id, given.code ?? ""), "hex");
  if (!given.code?.trim() || !timingSafeEqual(want, got)) {
    await codes.setCached(key(door.id), JSON.stringify({ ...issued, tries: issued.tries + 1 }), secondsLeft(issued.until));
    return { ok: false, reason: "That code is not right." };
  }
  // One use: a spent code never opens the door again.
  await codes.setCached(key(door.id), JSON.stringify({ ...issued, until: 0 }), 1);
  return { ok: true, by: "code" };
}
