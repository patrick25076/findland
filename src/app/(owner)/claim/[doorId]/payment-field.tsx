import type { Door } from "@/contracts/door";
import { howToPayAsText, howToPayView } from "@/payment/pay-block";
import { savePayment } from "./payment-action";

// One field. The guest always pays the business the way it already takes payment: we only pass it on.
export function PaymentField({ door }: { door: Door }) {
  return (
    <form action={savePayment} className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm" data-testid="payment-form">
      <input type="hidden" name="doorId" value={door.id} />
      <h2 className="text-sm font-semibold uppercase text-zinc-500">How the guest pays you</h2>
      <label>
        Paste your own payment link (bank, MobilePay, invoice), or write &ldquo;on arrival, card or cash&rdquo;
        <input
          name="howToPay"
          type="text"
          maxLength={300}
          defaultValue={howToPayAsText(door.howToPay)}
          placeholder="https://... or on arrival, card or cash"
          className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-3 text-lg"
        />
      </label>
      <p className="text-sm text-zinc-600" data-testid="payment-now">
        Guests are told now: {howToPayView(door).text}
      </p>
      <p className="text-sm text-zinc-500">
        Empty means you send the payment details yourself. We show your link to the guest and never take or
        process the guest&apos;s money.
      </p>
      <button className="w-full rounded-xl bg-zinc-900 px-4 py-4 text-xl font-semibold text-white">Save how guests pay</button>
    </form>
  );
}
