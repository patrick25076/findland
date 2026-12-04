// Checks what the business typed, then opens a CREEM checkout for the confirmed listing.
import { randomUUID } from "node:crypto";
import { buyLimit } from "@/pay/buy-limit";
import { checkListing } from "@/pay/listing";
import { payConfigured } from "@/pay/mode";
import { checkoutLink } from "@/pay/orders";
import { sharedStore } from "@/store/shared";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const doorId = (url.searchParams.get("doorId") ?? "").slice(0, 120);
  const back = (why: string) => Response.redirect(new URL(`/owners/listing?doorId=${encodeURIComponent(doorId)}&why=${encodeURIComponent(why)}`, url.origin), 303);
  if (!payConfigured()) return new Response("Payments are not set up on this site yet.", { status: 503 });
  const door = doorId ? await sharedStore.getDoor(doorId).catch(() => null) : null;
  if (!door || door.status === "off") return Response.redirect(new URL("/owners/listing", url.origin), 303);
  if (url.searchParams.get("speaks") !== "1") return back("Tick the box to say you are allowed to speak for this business.");
  const checked = checkListing(door, { bookingLink: url.searchParams.get("bookingLink") ?? "", phone: url.searchParams.get("phone") ?? "" });
  if (!checked.ok) return back(checked.why);
  if (await buyLimit(request.headers)) return new Response("Too many checkouts started from here. Wait an hour, then try again.", { status: 429 });
  try {
    return Response.redirect(await checkoutLink({ kind: "listing", doorId: door.id, bookingLink: checked.bookingLink, phone: checked.phone }, `listing_${randomUUID()}`), 303);
  } catch (e) {
    console.log(`listing buy error ${e instanceof Error ? e.message : String(e)}`);
    return back("The checkout could not be opened. Try again in a minute.");
  }
}
