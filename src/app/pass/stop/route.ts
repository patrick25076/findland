// The stop link in every northern lights email.
import { page } from "@/edition-site/shell";
import { stopAuroraEmail } from "@/pay/aurora-email";
import { normalPassCode } from "@/pay/orders";
import { PAY_STYLE } from "@/pay/pages";

export async function GET(request: Request) {
  const code = normalPassCode(new URL(request.url).searchParams.get("code") ?? "");
  const done = code ? await stopAuroraEmail(code).catch(() => false) : false;
  return page({
    path: "/pass/stop",
    title: "Northern lights emails",
    description: "Stop the northern lights emails of a Findland Pass.",
    body: `${PAY_STYLE}<section class="page-head"><div class="wrap"><h1>${done ? "Stopped." : "Code not found."}</h1>
      <p class="lede">${done ? "No more northern lights emails go to you. Your address is deleted from the pass. The pass itself keeps working." : "We could not find that pass code. Open the link from the email again."}</p></div></section>`,
    bodyClass: "pay",
  });
}
