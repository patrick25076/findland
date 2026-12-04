import { creemMode, type Env } from "@/pay/mode";

// Small shared pieces for the pages that take money (/pass, /owners/listing, /sales), in the Edition look.

export const SUPPORT_EMAIL = "bookings@findland.app";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** The small label every page that takes money shows while real payments are off. Empty in live mode. */
export function testLabel(env: Env = process.env): string {
  if (creemMode(env) === "live") return "";
  return `<p class="pay-test" data-test-mode="1" title="Payments on this page use CREEM test mode. No real card is charged.">Test mode: no real money is taken</p>`;
}

export const PAY_STYLE = `<style>
.pay .wrap{max-width:860px}
.pay .page-head h1{max-width:16ch;font-size:clamp(2.4rem,4.6vw,4.4rem)}
.pay .lede{max-width:56ch;margin-top:1.1rem}
.pay-test{display:inline-block;margin:0 0 1.2rem;padding:.2rem .8rem;border:1px solid #d9b96a;border-radius:999px;background:#d9b96a22;color:#ecd9a6;font:600 .8rem/1.6 var(--ui);letter-spacing:.02em}
.pay-card{border:1px solid var(--line);border-radius:18px;padding:26px;background:#0c1116b8;margin:1.6rem 0;max-width:640px}
.pay-price{font:800 2.6rem/1 var(--display);color:var(--aurora)}
.pay-price small{font:400 .95rem var(--text);color:var(--quiet);margin-left:.6rem}
.pay-list{margin:1.1rem 0;padding-left:1.2rem;color:#cdd3cd;line-height:1.7}
.pay-btn{display:inline-block;margin-top:.6rem;padding:.9rem 1.6rem;border-radius:999px;border:0;background:var(--aurora);color:#05070c;font:700 1.05rem var(--ui);text-decoration:none;cursor:pointer}
.pay-note,.pay-note a{color:var(--quiet);font-size:.88rem;line-height:1.6;max-width:64ch}
.pay-note a,.pay-text a{text-decoration:underline;text-underline-offset:3px}
.pay-code{font:800 clamp(2rem,6vw,3.2rem)/1.1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;color:var(--aurora);margin:.6rem 0;user-select:all}
.pay-say{border-left:3px solid var(--aurora);padding:.4rem 0 .4rem 1rem;margin:1rem 0;color:#e6ebe6;font-size:1.05rem}
.pay-text{max-width:70ch;color:#cdd3cd;margin:.8rem 0;line-height:1.65}
.pay-sec{border-top:1px solid var(--line);padding:clamp(32px,4vw,56px) 0}
.pay-sec h2{font:800 clamp(1.4rem,2.2vw,2rem)/1.1 var(--display);margin-bottom:.8rem}
.pay-field{display:block;margin:.9rem 0}.pay-field span{display:block;color:var(--quiet);font-size:.88rem;margin-bottom:.3rem}
.pay-field input[type=text],.pay-field input[type=url],.pay-field input[type=tel],.pay-field select{width:100%;padding:.7rem .9rem;border-radius:10px;border:1px solid var(--line);background:#05070c;color:#e6ebe6;font:400 1rem var(--text)}
.pay-check{display:flex;gap:.6rem;align-items:flex-start;margin:.9rem 0;color:#cdd3cd}
.pay-table{border-collapse:collapse;width:100%;font-size:.95rem}
.pay-table th,.pay-table td{text-align:left;padding:.6rem .6rem;border-top:1px solid var(--line)}
.pay-table th{color:var(--quiet);font-weight:500}.pay-table td.num,.pay-table th.num{text-align:right}
.pay-big{display:flex;gap:2.4rem;flex-wrap:wrap;margin:1.4rem 0}
.pay-big div b{display:block;font:800 3rem/1 var(--display);color:var(--aurora)}.pay-big div span{color:var(--quiet);font-size:.9rem}
</style>`;

export const LEGAL_LINE = `<p class="pay-note">Payment is handled by CREEM, the seller of record, which also sends your receipt. Findland sells access to its own software only and never takes money for a tour or a booking. <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · Help: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>`;
