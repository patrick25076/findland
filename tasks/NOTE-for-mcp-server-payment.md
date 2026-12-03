# Note for the mcp-server owner: how the guest pays (task husky1)

The app's tools at `https://findland.app/api/mcp` now return optional payment fields. Nothing was renamed or
removed, and `mcp-server/` was not touched. Show them on the cards when you have a minute.

The rule behind them: Findland never takes the guest's money. The guest pays the business the way that
business already takes payment. We only pass on what the business or its own site says.

## On a business: `find_businesses` (each item) and `get_door`

| Field | Type | Meaning |
|---|---|---|
| `howToPay.kind` | `"on_arrival"`, `"payment_link"` or `"business_sends"` | Always present. `business_sends` is the default when the owner set nothing |
| `howToPay.text` | string | One sentence, ready to show |
| `howToPay.url` | string, only for `payment_link` | The business's own payment page. Show it as a link. We never process it |
| `paymentTerms` | `{ text, sourceUrl }`, optional | A payment sentence from the business's own pages, word for word |
| `cancellation` | `{ text, sourceUrl }`, optional | The cancellation sentence from the business's own pages |

The same two sentences are also in `facts` with `about: "payment"` and `about: "cancellation"`.

## On a booking: `request_booking`, `get_booking`, `cancel_booking`

`pay` is present only when the booking is confirmed (`status` is `confirmed`, `in_window` or `charged`).

| Field | Type | Meaning |
|---|---|---|
| `pay.whatToPay.text` | string | Always present. Says the total, or says that the price is not on the site |
| `pay.whatToPay.total` | number (euro), optional | Price per person times people. Only when a per person price for the booked offer is on the business's own site. Missing means unknown: do not work out a total yourself |
| `pay.whatToPay.currency` | `"EUR"`, with `total` | |
| `pay.whatToPay.pricePerPerson`, `people` | numbers, with `total` | The two numbers behind the total |
| `pay.whatToPay.offer`, `priceAsWritten` | strings, optional | The offer that matched and its price as the site wrote it |
| `pay.whatToPay.sourceUrl` | string, optional | The page the price came from |
| `pay.howToPay` | `{ kind, text, url? }` | Same shape as on the business |
| `pay.paymentTerms`, `pay.cancellation` | `{ text, sourceUrl }`, optional | Same as on the business |
| `pay.paidTo` | string | "The guest pays X directly. Findland never takes the guest's money." |

## One example

`get_booking` for a confirmed husky safari for 2 at `door-demo-husky`:

```json
{
  "bookingId": "…",
  "doorId": "door-demo-husky",
  "status": "in_window",
  "channel": "form",
  "pay": {
    "whatToPay": {
      "text": "€190 in total: 2 people x €95 per person for Husky safari, 2 hours. Price from the business's own site.",
      "total": 190,
      "currency": "EUR",
      "pricePerPerson": 95,
      "people": 2,
      "offer": "Husky safari, 2 hours",
      "priceAsWritten": "€95 per person",
      "sourceUrl": "https://findland.app/hankikoira-husky-farm"
    },
    "howToPay": { "kind": "on_arrival", "text": "Pay on arrival at the business, card or cash." },
    "paymentTerms": { "text": "Pay on arrival at the farm, by card or cash. No deposit.", "sourceUrl": "https://findland.app/hankikoira-husky-farm" },
    "cancellation": { "text": "Free cancellation up to 24 hours before the start.", "sourceUrl": "https://findland.app/hankikoira-husky-farm" },
    "paidTo": "The guest pays Hankikoira Husky Farm directly. Findland never takes the guest's money."
  }
}
```

For a card, three lines are enough: `pay.whatToPay.text`, `pay.howToPay.text` (with `url` as a link when it
is there) and `pay.cancellation.text`.

Other cases you will see:
- Kuura Aurora Tours (`door-demo-aurora`): `howToPay.kind` is `payment_link`, `url` is
  `https://findland.app/kuura-aurora-tours/pay`, a page of ours that says where the business's own payment
  page would open.
- A plumber with no prices: no `total`, `whatToPay.text` says the business tells the guest the amount, and
  `howToPay.kind` is `business_sends`.
- A request that fits two offers with different prices ("husky safari" at the farm): no `total`, the text
  lists both prices.

Shapes: `src/contracts/how-to-pay.ts` and `src/contracts/pay-block.ts`. Logic: `src/payment/pay-block.ts`.
