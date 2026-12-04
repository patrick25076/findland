// findland.app/privacy: what we keep about a buyer and a user, in plain words.
import { page } from "@/edition-site/shell";
import { PAY_STYLE, SUPPORT_EMAIL } from "@/pay/pages";

export function GET() {
  const body = `${PAY_STYLE}
    <section class="page-head"><div class="wrap">
      <h1>Privacy.</h1>
      <p class="lede">We keep as little as we can. Using Findland through an AI assistant needs no account and no email address.</p>
    </div></section>
    <section class="pay-sec"><div class="wrap">
      <h2>When you use the connector</h2>
      <p class="pay-text">We keep what your assistant asks (the search words, the business, the date) to answer and to count use. Limits are counted on a one-way hash of your IP address, not on the address itself.</p>
      <h2 style="margin-top:2rem">When you buy</h2>
      <p class="pay-text">Your card details and your name go to CREEM (creem.io), the seller of record, never to us. CREEM keeps your email for the receipt and its own legal duties.</p>
      <p class="pay-text">Findland Pass: we keep the pass code, the time of payment and the amount. We keep your email address only if you tick the northern lights box at checkout, and we use it only for that email, at most once a night. Every email has a link that stops them and deletes the address from the pass.</p>
      <p class="pay-text">Claimed listing: we keep the business, the booking link and the phone number you confirmed, and show them publicly as confirmed by the business.</p>
      <h2 style="margin-top:2rem">Who else handles data</h2>
      <p class="pay-text">CREEM (payments), Vercel and Upstash (hosting and storage), Resend (sending the northern lights email). We sell no data.</p>
      <h2 style="margin-top:2rem">Your rights</h2>
      <p class="pay-text">Ask what we hold about you, or ask us to delete it: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. A business can remove its listing on <a href="/owners">the owners page</a>.</p>
    </div></section>`;
  return page({ path: "/privacy", title: "Privacy: Findland", description: "What Findland keeps about buyers and users, and how to have it deleted.", body, bodyClass: "pay" });
}
