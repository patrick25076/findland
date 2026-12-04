import { after } from "next/server";
import { z } from "zod";
import { readPageOnBoat } from "../../../../../browser/boat/read-visit";
import { runBrowserCheck } from "@/availability/browser-check";
import { PENDING_SECONDS, browserAllowed, storeCheck, storedCheck } from "@/availability/check";
import { sharedLimitStore } from "@/availability/limits";
import { appUrl } from "@/owner-channel/form/boat-channel";
import { sharedStore } from "@/store/shared";

// One read only browser visit is 20 to 45 seconds: machine start, the page, a few clicks, screenshot, delete.
export const maxDuration = 120;

const Input = z.object({ checkId: z.string().min(1).max(60) });

// Starts the browser visit for a check that check_availability stored as "checking", and answers at once.
// Only such a check can start a browser, and only once: the page, date and people come from the stored check.
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { checkId }" }, { status: 400 });
  const { checkId } = parsed.data;
  if (!browserAllowed()) return Response.json({ error: "No browser can be used here" }, { status: 503 });
  const store = sharedLimitStore();
  const pending = await storedCheck(store, checkId);
  if (!pending || pending.status !== "checking") return Response.json({ error: "No waiting check with this id" }, { status: 404 });
  // One browser per check: the claim outlives the stored "checking" answer, so the same check cannot start a second one.
  if (!(await store.claim(`avail:browsing:${checkId}`, PENDING_SECONDS + 30).catch(() => false))) return Response.json({ checkId, started: false }, { status: 202 });

  after(async () => {
    try {
      const out = await runBrowserCheck(pending, appUrl(), { store, read: readPageOnBoat, now: () => new Date() });
      await storeCheck(store, out);
      await sharedStore
        .log({ kind: "owner", doorId: pending.businessId, text: `A browser read ${pending.businessName}'s own booking page for ${pending.date}, ${pending.people} people, and stopped there: ${out.note}` })
        .catch(() => {});
    } catch (e) {
      console.log(`[availability] browser ${checkId} error ${(e as Error).message}`);
      await storeCheck(store, {
        ...pending,
        status: "could_not_read",
        note: `We could not read ${pending.businessName}'s booking page, so we do not know if ${pending.date} is free. Check on their own page.`,
      });
    }
  });
  return Response.json({ checkId, started: true }, { status: 202 });
}
