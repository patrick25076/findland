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
      <p class="pay-text">What we receive: the name of the tool your assistant calls and what it sends with it. That is the search words, the business, the date, the number of people, a question about a business and, when you ask for a booking plan, the first name you gave. We do not receive your chat, your account at ChatGPT or Claude or your email address, and we receive an exact location only if you or your phone give exact numbers.</p>
      <p class="pay-text">Where to see the northern lights: this tool uses the place you name, or the approximate position your app passes on, for that one answer only; we do not store it and we do not write it to our log.</p>
      <p class="pay-text">What we keep, and for how long: the latest 2,000 tool calls with what was sent, after which the oldest drop off. A booking plan, with the first name on it, for 14 days. Counts of use per tool, per hour and per assistant for 40 days, with no names and no addresses in them (today's are on <a href="/stats">the stats page</a>).</p>
      <p class="pay-text">What is public: the words of a recent search can show on <a href="/live">the live screen</a>, with no name and no address next to them. Do not put personal details into a search.</p>
      <p class="pay-text">Your network address: use limits and the count of different callers work on a one-way hash of the address, never on the address itself. The limit counters end at midnight. The hash for counting callers uses a secret that changes every day and is deleted after two days. Our hosting companies keep technical request logs, which include network addresses, under their own rules.</p>
      <p class="pay-text">Why: to answer the request, to keep the service from being overloaded and to count how much it is used. We build no profile of you and show no adverts.</p>
      <h2 style="margin-top:2rem">When you buy</h2>
      <p class="pay-text">Your card details and your name go to CREEM (creem.io), the seller of record, never to us. CREEM keeps your email for the receipt and its own legal duties.</p>
      <p class="pay-text">Findland Pass: we keep the pass code, the time of payment and the amount. We keep your email address only if you tick the northern lights box at checkout, and we use it only for that email, at most once a night. Every email has a link that stops them and deletes the address from the pass.</p>
      <p class="pay-text">Claimed listing: we keep the business, the booking link and the phone number you confirmed, and show them publicly as confirmed by the business.</p>
      <h2 style="margin-top:2rem">Who else handles data</h2>
      <p class="pay-text">CREEM (payments), Vercel, Railway and Upstash (hosting and storage), Resend (sending the northern lights email). To answer a request, parts of it go to the services that do the work: Keenable (reading business websites and answering a question from them), boat (opening a business\u2019s own booking calendar) and Kiwi.com (flight prices for the dates you ask about). None of them gets your name from us. We sell no data.</p>
      <h2 style="margin-top:2rem">Your rights</h2>
      <p class="pay-text">Ask what we hold about you, or ask us to delete it: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. You can also open an issue on <a href="https://github.com/patrick25076/findland/issues">our public tracker</a> and say only that you have a privacy request: we answer with a private way to continue. More help: <a href="/support">the help page</a>. A business can remove its listing on <a href="/owners">the owners page</a>.</p>
    </div></section>`;
  return page({ path: "/privacy", title: "Privacy: Findland", description: "What Findland keeps about buyers and users, and how to have it deleted.", body, bodyClass: "pay" });
}
