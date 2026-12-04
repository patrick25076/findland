// findland.app/owners/listing?doorId=...: a business confirms its own booking link and phone. One payment through CREEM.
import { connection } from "next/server";
import { page } from "@/edition-site/shell";
import { engineView } from "@/engines/engines";
import { confirmedFor, linkRule } from "@/pay/listing";
import { LEGAL_LINE, PAY_STYLE, SUPPORT_EMAIL, esc, testLabel } from "@/pay/pages";
import { LISTING_ENDS, PRICES, euros } from "@/pay/prices";
import { sharedStore } from "@/store/shared";

const WHAT = `<ul class="pay-list">
          <li>You set the booking link travellers should use. AI assistants show it as "confirmed by the business" and prefer it over other links.</li>
          <li>You confirm your phone number, shown the same way.</li>
          <li>It does not change where you appear in search results. Position cannot be bought on Findland.</li>
          <li>Being found on Findland stays free, with or without this.</li>
        </ul>`;

export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  const doorId = (params.get("doorId") ?? "").slice(0, 120);
  const why = (params.get("why") ?? "").slice(0, 400);
  const door = doorId ? await sharedStore.getDoor(doorId).catch(() => null) : null;
  const price = `${euros(PRICES.listing.cents)} €`;
  const head = `${testLabel()}
      <h1 id="listing-title">Confirm your listing.</h1>
      <p class="lede">Tell AI assistants which booking link and phone number are really yours. ${price} once for this winter season, until ${LISTING_ENDS}. No subscription.</p>`;

  let inner: string;
  if (!door || door.status === "off") {
    inner = `${head}
      <div class="pay-card">${WHAT}
        <form action="/owners" method="get"><label class="pay-field"><span>Find your business first</span><input type="text" name="q" placeholder="Business name or website" required></label>
        <button class="pay-btn" type="submit">Search</button></form>
        <p class="pay-note" style="margin-top:1rem">On the list, choose "Confirm listing" next to your business.</p>
      </div>`;
  } else {
    const rule = linkRule(door);
    const held = engineView(door.id).bookUrl ?? door.website ?? "";
    const now = await confirmedFor(door.id).catch(() => undefined);
    inner = `${head}
      <div class="pay-card">
        <p class="pay-price">${price}<small>once, VAT included</small></p>
        <p class="pay-text"><b>${esc(door.name)}</b>${door.town ? `, ${esc(door.town)}` : ""}</p>
        ${now ? `<p class="pay-text">Already confirmed until ${esc(now.validUntil.slice(0, 10))}: ${esc(now.bookingLink ?? "")} ${esc(now.phone ?? "")}. Paying again replaces it.</p>` : ""}
        ${why ? `<p class="pay-test" role="alert">${esc(why)}</p>` : ""}
        ${WHAT}
        ${
          !rule
            ? `<p class="pay-text">We hold no website for this business, so we cannot check a link here. Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> and we set it up by hand.</p>`
            : `<form action="/owners/listing/buy" method="get">
          <input type="hidden" name="doorId" value="${esc(door.id)}">
          <label class="pay-field"><span>Your booking link (must be ${esc(rule)})</span><input type="url" name="bookingLink" value="${esc(held)}" required maxlength="300"></label>
          <label class="pay-field"><span>Your phone number${door.phone ? ` (we hold ${esc(door.phone)})` : ""}. Leave empty to confirm only the link</span><input type="tel" name="phone" value="${esc(door.phone ?? "")}" maxlength="30"></label>
          <label class="pay-check"><input type="checkbox" name="speaks" value="1" required><span>I am allowed to speak for ${esc(door.name)}.</span></label>
          <button class="pay-btn" type="submit">Confirm for ${price}</button>
        </form>
        <p class="pay-note" style="margin-top:1rem">Why the link must be on your own address: paying does not prove who you are, so we only take a link on the website we already hold for you. A different booking page or a new phone number? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> and we check it by hand.</p>`
        }
      </div>`;
  }
  return page({
    path: "/owners/listing",
    title: "Confirm your listing: Findland",
    description: `A Rovaniemi business confirms its own booking link and phone for AI assistants. ${euros(PRICES.listing.cents)} euros once for the winter season.`,
    body: `${PAY_STYLE}<section class="page-head" aria-labelledby="listing-title"><div class="wrap">${inner}${LEGAL_LINE}</div></section>`,
    bodyClass: "pay",
  });
}
