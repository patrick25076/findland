// Where CREEM sends the business after paying. The listing is confirmed once CREEM says paid.
import { page } from "@/edition-site/shell";
import { LEGAL_LINE, PAY_STYLE, SUPPORT_EMAIL, esc, testLabel } from "@/pay/pages";
import { fulfilCheckout, type Order } from "@/pay/orders";
import { sharedStore } from "@/store/shared";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("checkout_id") ?? "";
  let order: Order | null = null;
  try {
    order = id ? await fulfilCheckout(id) : null;
  } catch (e) {
    console.log(`listing thanks error ${e instanceof Error ? e.message : String(e)}`);
  }
  let inner: string;
  if (order?.kind === "listing") {
    const door = await sharedStore.getDoor(order.doorId ?? "").catch(() => null);
    inner = `<h1 id="listing-title">Your listing is confirmed.</h1>
      <p class="lede">From now until ${esc(order.validUntil.slice(0, 10))}, AI assistants that use Findland show this for ${esc(door?.name ?? "your business")} as confirmed by the business:</p>
      <div class="pay-card">
        ${order.bookingLink ? `<p class="pay-text">Booking link: <b>${esc(order.bookingLink)}</b></p>` : ""}
        ${order.phone ? `<p class="pay-text">Phone: <b>${esc(order.phone)}</b></p>` : ""}
        <p class="pay-note">To change it or take it down, write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
      </div>`;
  } else if (/^[A-Za-z0-9_]{6,80}$/.test(id)) {
    inner = `<h1 id="listing-title">Waiting for the payment.</h1>
      <p class="lede">CREEM has not told us yet that this checkout is paid. That can take a few seconds.</p>
      <p class="pay-text"><a class="pay-btn" href="/owners/listing/thanks?checkout_id=${esc(id)}">Look again</a></p>
      <p class="pay-text">Paid, and still nothing after a minute? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with the order number from your CREEM receipt.</p>`;
  } else {
    inner = `<h1 id="listing-title">No payment found.</h1><p class="pay-text"><a class="pay-btn" href="/owners/listing">Confirm your listing</a></p>`;
  }
  const res = page({
    path: "/owners/listing/thanks",
    title: "Listing confirmed: Findland",
    description: "Your Findland listing is confirmed.",
    body: `${PAY_STYLE}<section class="page-head" aria-labelledby="listing-title"><div class="wrap">${testLabel()}${inner}${LEGAL_LINE}</div></section>`,
    bodyClass: "pay",
  });
  res.headers.set("cache-control", "no-store");
  res.headers.set("x-robots-tag", "noindex");
  return res;
}
