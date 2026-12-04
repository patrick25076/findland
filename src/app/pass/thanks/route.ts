// findland.app/pass/thanks: where CREEM sends the buyer after paying. Shows the pass code once CREEM says paid.
import { page } from "@/edition-site/shell";
import { LEGAL_LINE, PAY_STYLE, SUPPORT_EMAIL, esc, testLabel } from "@/pay/pages";
import { fulfilCheckout, type Order } from "@/pay/orders";

const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", day: "numeric", month: "long", year: "numeric" });

function paid(order: Order): string {
  return `<h1 id="pass-title">Your pass is ready.</h1>
      <p class="lede">This is your code. Keep this page or write the code down.</p>
      <div class="pay-card">
        <p class="pay-code" data-pass-code>${esc(order.code)}</p>
        <p class="pay-note">Valid until ${dayFmt.format(new Date(order.validUntil))}.</p>
        <p class="pay-text">Say this once to your assistant, in the chat where Findland is added:</p>
        <p class="pay-say">My Findland pass is ${esc(order.code)}</p>
        <p class="pay-text">From then on it checks live places and price history for you as often as you ask.</p>
        ${order.auroraEmail ? `<p class="pay-text">You ticked the northern lights box: on a night when the outlook for Rovaniemi turns good, one email goes to the address you gave at checkout. Every email has a link to stop them.</p>` : ""}
      </div>
      <p class="pay-text">Not added yet? <a href="/connect">Add Findland to ChatGPT or Claude</a>, it takes a minute.</p>`;
}

const waiting = (id: string) => `<h1 id="pass-title">Waiting for the payment.</h1>
      <p class="lede">CREEM has not told us yet that this checkout is paid. That can take a few seconds.</p>
      <p class="pay-text"><a class="pay-btn" href="/pass/thanks?checkout_id=${esc(id)}">Look again</a></p>
      <p class="pay-text">Paid, and still no code after a minute? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with the order number from your CREEM receipt. We answer the same day.</p>`;

const none = `<h1 id="pass-title">No payment found.</h1>
      <p class="lede">This page shows your pass code after you pay.</p>
      <p class="pay-text"><a class="pay-btn" href="/pass">See the Findland Pass</a></p>`;

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("checkout_id") ?? "";
  let inner = none;
  if (id) {
    let order: Order | null = null;
    try {
      order = await fulfilCheckout(id);
    } catch (e) {
      console.log(`pass thanks error ${e instanceof Error ? e.message : String(e)}`);
    }
    inner = order?.kind === "pass" ? paid(order) : /^[A-Za-z0-9_]{6,80}$/.test(id) ? waiting(id) : none;
  }
  const res = page({
    path: "/pass/thanks",
    title: "Your Findland Pass",
    description: "Your Findland Pass code.",
    body: `${PAY_STYLE}<section class="page-head" aria-labelledby="pass-title"><div class="wrap">${testLabel()}${inner}${LEGAL_LINE}</div></section>`,
    bodyClass: "pay",
  });
  res.headers.set("cache-control", "no-store");
  res.headers.set("x-robots-tag", "noindex");
  res.headers.set("referrer-policy", "no-referrer");
  return res;
}
