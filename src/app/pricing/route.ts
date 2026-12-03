// findland.app/pricing: outcome-based fees for business owners.
import { FEES, page } from "@/edition-site/shell";

const BODY = `    <section class="page-head pricing-head" aria-labelledby="pricing-title"><div class="wrap business-grid">
      <div><h1 id="pricing-title">Pay for bookings, not listings.</h1><p class="lede">€3 per confirmed booking. On bookings over €150, 2% of the booking, up to €8. You see the exact fee before you say yes. Your first 5 bookings are free. Nothing for requests, questions or bookings you decline.</p>
        <p class="fee-note">Charged from a prepaid CREEM wallet once the cancellation window has passed. A cancelled booking costs nothing.</p>
        <div class="owner-actions"><a class="button bright" href="/owners">Claim your business</a><a class="button ghost" href="/how-it-works">How it works</a></div></div>
      ${FEES}
    </div></section>
    <section class="story" aria-labelledby="why-title"><div class="wrap">
      <div class="story-head" data-reveal><h2 id="why-title">You pay when it works.</h2><p class="lede">A listing or a question costs nothing. The fee comes only after a guest’s booking is confirmed and the cancellation window has passed.</p></div>
      <ul class="owner-lines wide" data-reveal>
        <li><p><b>Your first 5 bookings are free.</b> Their credit is added when you claim.</p></li>
        <li><p><b>Top up when you like.</b> Packs of 30, 75 or 150 credits. One credit is one euro.</p></li>
        <li><p><b>One clear fee.</b> You see the exact fee before you say yes. No subscription.</p></li>
        <li><p><b>Wallet empty, door paused.</b> Assistants still see your facts, they just cannot send requests until you top up.</p></li>
      </ul>
    </div></section>`;

export function GET() {
  return page({
    path: "/pricing",
    title: "FindLand pricing: pay only for confirmed bookings",
    description:
      "Free to list. €3 per confirmed booking, and on bookings over €150, 2% of the booking up to €8. Your first 5 bookings are free. Nothing for requests, questions or bookings you decline.",
    body: BODY,
  });
}
