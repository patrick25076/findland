// findland.app/pass/buy: a plain link that opens a CREEM checkout for the Findland Pass.
import { randomUUID } from "node:crypto";
import { auroraEmailOn } from "@/pay/aurora-email";
import { buyLimit } from "@/pay/buy-limit";
import { payConfigured } from "@/pay/mode";
import { checkoutLink } from "@/pay/orders";

export async function GET(request: Request) {
  if (!payConfigured()) return new Response("Payments are not set up on this site yet.", { status: 503 });
  if (await buyLimit(request.headers)) return new Response("Too many checkouts started from here. Wait an hour, then try again.", { status: 429 });
  try {
    return Response.redirect(await checkoutLink({ kind: "pass", auroraBox: auroraEmailOn() }, `pass_${randomUUID()}`), 303);
  } catch (e) {
    console.log(`pass buy error ${e instanceof Error ? e.message : String(e)}`);
    return new Response("The checkout could not be opened. Try again in a minute.", { status: 502 });
  }
}
