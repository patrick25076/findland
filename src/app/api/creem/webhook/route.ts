import { fakes } from "@/fakes/instances";
import { creemWallet } from "@/creem/instance";
import { handleCreemWebhook } from "@/creem/webhook";
import { fulfilCheckout } from "@/pay/orders";
import { routeCreemWebhook } from "@/pay/webhook";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const result = await routeCreemWebhook(rawBody, request.headers.get("creem-signature"), {
    wallet: (body, signature, secret) => handleCreemWebhook(body, signature, { secret, wallet: creemWallet, store: fakes.store }),
    paid: async (checkoutId) => {
      await fulfilCheckout(checkoutId);
    },
  });
  return new Response(result.text, { status: result.status });
}
