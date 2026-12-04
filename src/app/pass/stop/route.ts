// The stop link in every northern lights email.
import { page } from "@/edition-site/shell";
import { stopAuroraEmail } from "@/pay/aurora-email";
import { normalPassCode } from "@/pay/orders";
import { PAY_STYLE } from "@/pay/pages";
import { defaultCounter } from "@/safe/limits";
import { tooManyCodeTries } from "@/safety/pay-guards";

export async function GET(request: Request) {
  // sec1: this page says whether a code exists, so one address gets 20 tries an hour.
  const limited = await tooManyCodeTries(request.headers, defaultCounter());
  const code = limited ? null : normalPassCode(new URL(request.url).searchParams.get("code") ?? "");
  const done = code ? await stopAuroraEmail(code).catch(() => false) : false;
  const title = limited ? "Too many tries." : done ? "Stopped." : "Code not found.";
  const text = limited
    ? "Too many codes were tried from here in the last hour. Wait an hour, then open the link from the email again."
    : done
      ? "No more northern lights emails go to you. Your address is deleted from the pass. The pass itself keeps working."
      : "We could not find that pass code. Open the link from the email again.";
  const res = page({
    path: "/pass/stop",
    title: "Northern lights emails",
    description: "Stop the northern lights emails of a Findland Pass.",
    body: `${PAY_STYLE}<section class="page-head"><div class="wrap"><h1>${title}</h1>
      <p class="lede">${text}</p></div></section>`,
    bodyClass: "pay",
  });
  const out = limited ? new Response(res.body, { status: 429, headers: res.headers }) : res;
  out.headers.set("cache-control", "no-store");
  out.headers.set("x-robots-tag", "noindex");
  out.headers.set("referrer-policy", "no-referrer");
  return out;
}
