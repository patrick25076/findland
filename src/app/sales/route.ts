// findland.app/sales: for the jury. Paid orders and their sum, read from CREEM itself on every load.
import { page } from "@/edition-site/shell";
import { PAY_STYLE, esc } from "@/pay/pages";
import { readSales, type Sales } from "@/pay/sales";
import { keptFor } from "@/safety/pay-guards";

// sec1: one read of CREEM is kept 45 seconds, so reloading this page in a loop cannot use up our CREEM requests.
const kept = { real: keptFor(45, () => readSales({ includeTest: false })), preview: keptFor(45, () => readSales({ includeTest: true })) };

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency === "EUR" ? "€" : esc(currency)}`;

function body(s: Sales, preview: boolean): string {
  const total = s.totals.length ? s.totals.map((t) => money(t.cents, t.currency)).join(" + ") : "0.00 €";
  const modeLine =
    s.mode === "live"
      ? "Mode: LIVE. Real cards, real money."
      : "Mode: TEST. Real payments are not switched on yet, so the count of real sales is zero.";
  return `${PAY_STYLE}
    <section class="page-head" aria-labelledby="sales-title"><div class="wrap">
      <p class="pay-test" data-mode="${s.mode}" style="${s.mode === "live" ? "border-color:var(--aurora);color:var(--aurora);background:transparent" : ""}">${modeLine}</p>
      <h1 id="sales-title">Sales through CREEM.</h1>
      <p class="lede">Paid orders from real customers since 08:20 Finnish time on 4 December 2026, read from CREEM at ${timeFmt.format(new Date(s.readAt))}.</p>
      <div class="pay-big">
        <div><b data-orders>${s.counted ? s.orders : 0}</b><span>paid orders</span></div>
        <div><b data-total>${s.counted ? total : "0.00 €"}</b><span>paid by customers, VAT included</span></div>
      </div>
      ${s.counted && s.orders === 0 ? `<p class="pay-text">No real sale yet. This page shows zero until a real customer pays.</p>` : ""}
      ${preview && s.note ? `<p class="pay-test">${esc(s.note)}</p>` : ""}
    </div></section>
    <section class="pay-sec"><div class="wrap">
      <h2>${preview && !s.counted ? "Test payments (not counted)" : "Each order"}</h2>
      ${
        s.rows.length
          ? `<table class="pay-table"><thead><tr><th>Time (Finland)</th><th>Product</th><th class="num">Paid</th></tr></thead><tbody>${s.rows
              .map((r) => `<tr><td>${timeFmt.format(new Date(r.at))}</td><td>${esc(r.product)}</td><td class="num">${money(r.cents, r.currency)}</td></tr>`)
              .join("")}</tbody></table>`
          : `<p class="pay-text">None.</p>`
      }
      <p class="pay-note" style="margin-top:1.4rem">How this is counted: every payment with status "paid" in our CREEM store, in live mode only, created after 08:20 on 4 December 2026 Finnish time. Refunded payments are not counted. Payments from the team's own email addresses are left out${s.leftOut ? ` (${s.leftOut} left out so far)` : ""}. No buyer name or email is shown or kept on this page. Source: CREEM API, api.creem.io/v1/transactions/search.</p>
    </div></section>`;
}

export async function GET(request: Request) {
  const preview = new URL(request.url).searchParams.get("preview") === "test";
  let html: string;
  try {
    html = body(await (preview ? kept.preview() : kept.real()), preview);
  } catch (e) {
    console.log(`sales error ${e instanceof Error ? e.message : String(e)}`);
    html = `${PAY_STYLE}<section class="page-head"><div class="wrap"><h1>Sales through CREEM.</h1><p class="lede">CREEM could not be read just now, so no number is shown. Load the page again in a minute.</p></div></section>`;
  }
  const res = page({ path: "/sales", title: "Sales: Findland", description: "Paid orders through CREEM since 08:20 on 4 December 2026, counted from CREEM itself.", body: html, bodyClass: "pay" });
  res.headers.set("cache-control", "no-store");
  return res;
}
