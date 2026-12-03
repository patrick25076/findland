import { after } from "next/server";
import { z } from "zod";
import { claimBoatFill, getBoatFill, runBoatFill } from "@/owner-channel/form/boat-fill";

// One fill is about 15 seconds: machine start, 3 seconds for viewers, typing, proof download, delete.
export const maxDuration = 120;

const Input = z.object({ bookingId: z.string().min(1).max(100) });

// Starts the browser fill for one booking of the demo form door and answers at once.
// A booking is filled once: a second call for it starts nothing.
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { bookingId }" }, { status: 400 });
  const { bookingId } = parsed.data;
  const claim = await claimBoatFill(bookingId);
  if (claim === "not_found") return Response.json({ error: "No such booking" }, { status: 404 });
  if (claim === "not_allowed") {
    return Response.json({ error: "Only open bookings of the demo form door are filled" }, { status: 403 });
  }
  if (claim === "ok") {
    after(async () => {
      const t = Date.now();
      try {
        const s = await runBoatFill(bookingId);
        console.log(`[form] boat fill ${bookingId} ${Date.now() - t}ms ${s.status}${s.reason ? ` ${s.reason}` : ""}`);
      } catch (e) {
        console.log(`[form] boat fill ${bookingId} ${Date.now() - t}ms error ${(e as Error).message}`);
      }
    });
  }
  return Response.json({ bookingId, started: claim === "ok" }, { status: 202 });
}

export async function GET(req: Request) {
  const bookingId = new URL(req.url).searchParams.get("bookingId");
  const state = bookingId ? await getBoatFill(bookingId) : null;
  return Response.json(
    { boatKey: Boolean(process.env.BOAT_API_KEY), state: state ? { ...state, liveUrl: undefined } : null },
    { headers: { "cache-control": "no-store" } },
  );
}
