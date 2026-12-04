// findland.app/terms: what a buyer gets and how refunds work, in plain words.
import { page } from "@/edition-site/shell";
import { PAY_STYLE, SUPPORT_EMAIL } from "@/pay/pages";
import { LISTING_ENDS, PASS_DAYS, priceLabel } from "@/pay/prices";

export function GET() {
  const body = `${PAY_STYLE}
    <section class="page-head"><div class="wrap">
      <h1>Terms.</h1>
      <p class="lede">Findland is software that helps AI assistants find local businesses in Finland and read how to book them. These terms cover the two things you can buy from us.</p>
    </div></section>
    <section class="pay-sec"><div class="wrap">
      <h2>Who sells</h2>
      <p class="pay-text">Findland is built by the Findland team. Payments are handled by CREEM (creem.io), which is the seller of record: CREEM charges your card, adds the right VAT and sends your receipt.</p>
      <h2 style="margin-top:2rem">Findland Pass (${priceLabel("pass")}, one payment)</h2>
      <p class="pay-text">Access for one traveller to extra use of the Findland connector for ${PASS_DAYS} days from the payment: unlimited live availability checks and price history of tours. You get a short code. It is not a ticket and not a booking. Tours are booked and paid directly with each business, and Findland takes no money for them.</p>
      <p class="pay-text">Availability and prices are read from each business's own pages and booking systems at the time shown next to them. Seats are not held and can sell. Where we could not read something, the answer says so.</p>
      <h2 style="margin-top:2rem">Claimed listing (${priceLabel("listing")}, one payment)</h2>
      <p class="pay-text">Access for one business to manage its Findland listing until ${LISTING_ENDS}: the booking link and phone number you confirm are shown to travellers as confirmed by the business. It does not change where your business appears in search results: position cannot be bought. It is software access, not a promise of bookings. You must be allowed to speak for the business. A listing claimed by someone who is not allowed is removed, and the payer gets the money back.</p>
      <h2 style="margin-top:2rem">Refunds</h2>
      <p class="pay-text">Not happy? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> within 14 days of paying and you get the full amount back.</p>
      <h2 style="margin-top:2rem">The service</h2>
      <p class="pay-text">Findland is a young service built at a hackathon in December 2026. We run it with care, but it comes as it is, without a promise that it is always reachable. The northern lights outlook is a forecast, never a promise.</p>
      <h2 style="margin-top:2rem">Contact</h2>
      <p class="pay-text"><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> · <a href="/privacy">Privacy</a></p>
    </div></section>`;
  return page({ path: "/terms", title: "Terms: Findland", description: "What you get when you buy the Findland Pass or a claimed listing, and how refunds work.", body, bodyClass: "pay" });
}
