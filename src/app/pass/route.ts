// findland.app/pass: the Findland Pass for a traveller. One payment through CREEM, then a short code.
import { connection } from "next/server";
import { page } from "@/edition-site/shell";
import { auroraEmailOn } from "@/pay/aurora-email";
import { passGateOn } from "@/pay/gate";
import { LEGAL_LINE, PAY_STYLE, testLabel } from "@/pay/pages";
import { FREE_CHECKS_PER_DAY, PASS_DAYS, PRICES, euros } from "@/pay/prices";

export async function GET() {
  await connection();
  const email = auroraEmailOn();
  const gate = passGateOn();
  const body = `${PAY_STYLE}
    <section class="page-head" aria-labelledby="pass-title"><div class="wrap">
      ${testLabel()}
      <h1 id="pass-title">The Findland Pass.</h1>
      <p class="lede">Your AI assistant checks live places and prices for Rovaniemi tours as often as you like. One payment, no account, no subscription.</p>
      <div class="pay-card">
        <p class="pay-price">${euros(PRICES.pass.cents)} €<small>once, valid ${PASS_DAYS} days, VAT included</small></p>
        <ul class="pay-list">
          <li>Unlimited live availability checks: is the tour free on your date, at what time and price, read from the operator's own booking system.</li>
          <li>Price history of Rovaniemi tours, and what it says about booking now or waiting.</li>
          ${email ? "<li>An email on a night when the northern lights outlook for Rovaniemi turns good. Only if you tick the box at checkout, at most one a night.</li>" : ""}
        </ul>
        <a class="pay-btn" href="/pass/buy" rel="nofollow">Get the pass for ${euros(PRICES.pass.cents)} €</a>
        <p class="pay-note" style="margin-top:1rem">After paying you land on a page with a short code like FL-ABCD-2345. Tell it to your assistant once: "My Findland pass is FL-ABCD-2345".</p>
      </div>
      <p class="pay-text">${
        gate
          ? `Free without a pass: search, business profiles, the northern lights outlook and ${FREE_CHECKS_PER_DAY} availability checks a day.`
          : "Today everything in the connector is free to use, with or without a pass. The pass keeps your checks unlimited when free use gets a daily limit, and it pays for the service."
      } You book and pay every tour directly with the business. Findland never takes money for a tour.</p>
      ${LEGAL_LINE}
    </div></section>`;
  return page({
    path: "/pass",
    title: "Findland Pass: unlimited live checks for your Rovaniemi trip",
    description: `One payment of ${euros(PRICES.pass.cents)} euros. Your AI assistant checks live places and price history of Rovaniemi tours as often as you like.`,
    body,
    bodyClass: "pay",
  });
}
