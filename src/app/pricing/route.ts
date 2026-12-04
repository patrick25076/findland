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
      <div class="fee-calc" data-reveal>
        <div class="fee-in">
          <label for="fee-price">A booking worth <output id="fee-price-out" for="fee-price">€150</output></label>
          <input id="fee-price" type="range" min="20" max="600" step="10" value="150">
          <div class="fee-presets" role="group" aria-label="Examples"><button type="button" data-v="40">Sauna evening €40</button><button type="button" data-v="150">Husky ride €150</button><button type="button" data-v="400">Family ride €400</button></div>
        </div>
        <div class="fee-out" aria-live="polite"><span>You pay</span><b id="fee-value">€3</b><small id="fee-why">€3 per confirmed booking</small></div>
      </div>
      <ul class="packs" aria-label="Credit packs">
        <li data-reveal><b>30</b><span>credits</span><small>About 10 bookings</small></li>
        <li data-reveal class="pack-mid"><b>75</b><span>credits</span><small>About 25 bookings</small></li>
        <li data-reveal><b>150</b><span>credits</span><small>About 50 bookings</small></li>
      </ul>
      <p class="packs-note" data-reveal>One credit is one euro, paid through CREEM. Your first 5 bookings are free. If the wallet runs out, new requests stop until you top up.</p>
    </div></section>`;

export function GET() {
  return page({
    path: "/pricing",
    title: "FindLand pricing: pay only for confirmed bookings",
    description:
      "Free to list. €3 per confirmed booking, and on bookings over €150, 2% of the booking up to €8. Your first 5 bookings are free. Nothing for requests, questions or bookings you decline.",
    body: BODY,
    scripts: ["/edition/fee.js"],
  });
}
