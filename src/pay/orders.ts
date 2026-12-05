import { createHmac } from "node:crypto";
import { z } from "zod";
import { payCreem, type PayDeps } from "@/pay/creem";
import { creemTarget, type CreemMode } from "@/pay/mode";
import { LISTING_ENDS, PASS_DAYS, PRICES, isProductKind, type ProductKind } from "@/pay/prices";
import { sharedStore } from "@/store/shared";

// A paid CREEM checkout becomes an order here: a pass code for a traveller, or a claimed listing for a
// business. CREEM is the source of truth: an order exists only after CREEM itself says the checkout is paid.
// Everything is keyed by mode, so a test payment can never unlock anything on a live site.

export const AURORA_FIELD = "auroraEmail";
const KEEP_SECONDS = 200 * 86400;

export type Kv = {
  getCached(key: string): Promise<unknown>;
  setCached(key: string, value: string, seconds: number): Promise<void>;
};
export type OrderDeps = PayDeps & { kv?: Kv; now?: () => Date; appUrl?: string };

export const OrderSchema = z.object({
  kind: z.enum(["pass", "listing"]),
  mode: z.enum(["test", "live"]),
  checkoutId: z.string(),
  paidAt: z.string(),
  validUntil: z.string(),
  amountCents: z.number(),
  code: z.string().optional(),
  // Kept only when the buyer ticked the box at checkout.
  auroraEmail: z.string().optional(),
  doorId: z.string().optional(),
  bookingLink: z.string().optional(),
  phone: z.string().optional(),
});
export type Order = z.infer<typeof OrderSchema>;

const kvOf = (d: OrderDeps): Kv => d.kv ?? sharedStore;
const appUrlOf = (d: OrderDeps) => (d.appUrl ?? d.env?.APP_URL ?? process.env.APP_URL ?? "https://findland.app").replace(/\/+$/, "");

export async function readJson<T>(kv: Kv, key: string, schema: z.ZodType<T>): Promise<T | null> {
  const raw = await kv.getCached(key);
  if (raw === null || raw === undefined) return null;
  try {
    const parsed = schema.safeParse(typeof raw === "string" ? JSON.parse(raw) : raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const orderKey = (mode: CreemMode, checkoutId: string) => `pay:order:${mode}:${checkoutId}`;
export const passKey = (mode: CreemMode, code: string) => `pay:pass:${mode}:${code}`;
export const listingKey = (mode: CreemMode, doorId: string) => `pay:listing:${mode}:${doorId}`;
export const listKey = (mode: CreemMode, kind: ProductKind) => `pay:all:${mode}:${kind}`;

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** The pass code of a checkout: always the same for the same checkout, so a repeat can not make a second one. */
export function passCodeFor(checkoutId: string, apiKey: string): string {
  const bytes = createHmac("sha256", apiKey).update(`pass:${checkoutId}`).digest();
  const chars = Array.from({ length: 8 }, (_, i) => ALPHABET[bytes[i] % ALPHABET.length]).join("");
  return `FL-${chars.slice(0, 4)}-${chars.slice(4)}`;
}
export const normalPassCode = (text: string) => {
  const c = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 10 && c.startsWith("FL") ? `FL-${c.slice(2, 6)}-${c.slice(6)}` : null;
};

const productIds = new Map<string, string>();
async function productId(kind: ProductKind, deps: OrderDeps): Promise<string> {
  const p = PRICES[kind];
  const mode = creemTarget(deps.env ?? process.env).mode;
  // The price is part of the id: a new price in prices.ts makes a new product, the old one stays as it was.
  const externalId = `findland-${kind}-${p.cents}`;
  const known = productIds.get(`${mode}:${externalId}`);
  if (known) return known;
  const { data } = await payCreem<{ id: string }>(
    "POST",
    "/v1/products",
    { external_id: externalId, name: p.name, description: p.description, price: p.cents, currency: "EUR", billing_type: "onetime", tax_mode: "inclusive" },
    deps,
  );
  productIds.set(`${mode}:${externalId}`, data.id);
  return data.id;
}

export type CheckoutAsk =
  | { kind: "pass"; auroraBox?: boolean }
  | { kind: "listing"; doorId: string; bookingLink: string; phone: string };

/** Makes a CREEM checkout and returns its address. The buyer types their own email on CREEM's page. */
export async function checkoutLink(ask: CheckoutAsk, requestId: string, deps: OrderDeps = {}): Promise<string> {
  const pass = ask.kind === "pass";
  const { data } = await payCreem<{ checkout_url: string }>(
    "POST",
    "/v1/checkouts",
    {
      product_id: await productId(ask.kind, deps),
      request_id: requestId,
      success_url: `${appUrlOf(deps)}${pass ? "/pass/thanks" : "/owners/listing/thanks"}`,
      metadata: pass ? { product: "pass" } : { product: "listing", doorId: ask.doorId, bookingLink: ask.bookingLink, phone: ask.phone },
      ...(ask.kind === "pass" && ask.auroraBox
        ? { custom_fields: [{ type: "checkbox", key: AURORA_FIELD, label: "Email me if the northern lights look good", optional: true }] }
        : {}),
    },
    deps,
  );
  return data.checkout_url;
}

const CheckoutSchema = z.object({
  id: z.string(),
  status: z.string(),
  mode: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
  order: z.object({ status: z.string(), amount: z.number().optional(), amount_paid: z.number().nullish() }).nullish(),
  customer: z.union([z.string(), z.object({ email: z.string().optional() })]).nullish(),
  custom_fields: z.array(z.record(z.string(), z.unknown())).nullish(),
});

function ticked(fields: z.infer<typeof CheckoutSchema>["custom_fields"], key: string): boolean {
  const field = fields?.find((f) => f.key === key);
  if (!field) return false;
  const box = field.checkbox as { value?: unknown } | undefined;
  return box?.value === true || field.value === true;
}

/**
 * Adds an id to an index list. The store has no atomic add, so it reads back what it wrote and adds again when a
 * write at the same moment dropped it (two checkouts finished together), up to 3 times.
 */
async function addToList(kv: Kv, key: string, id: string) {
  for (let i = 0; i < 3; i++) {
    const list = (await readJson(kv, key, z.array(z.string()))) ?? [];
    if (list.includes(id)) return;
    await kv.setCached(key, JSON.stringify([...list, id]), KEEP_SECONDS);
  }
}

const indexed = (o: Order) => (o.kind === "pass" ? o.code : o.doorId);

/**
 * Turns a paid checkout into an order. Safe to call any number of times: the same checkout gives the same
 * order. Returns null when CREEM does not say "paid", so opening the thanks page by hand unlocks nothing.
 */
export async function fulfilCheckout(checkoutId: string, deps: OrderDeps = {}): Promise<Order | null> {
  if (!/^[A-Za-z0-9_]{6,80}$/.test(checkoutId)) return null;
  const target = creemTarget(deps.env ?? process.env);
  const kv = kvOf(deps);
  const kept = await readJson(kv, orderKey(target.mode, checkoutId), OrderSchema);
  if (kept) {
    // A retry: make sure the order is in its index too (an older order, or one written before this fix).
    const id = indexed(kept);
    if (id) await addToList(kv, listKey(target.mode, kept.kind), id);
    return kept;
  }

  const { data } = await payCreem<unknown>("GET", `/v1/checkouts?checkout_id=${encodeURIComponent(checkoutId)}`, undefined, deps);
  const c = CheckoutSchema.safeParse(data);
  if (!c.success) return null;
  const checkout = c.data;
  const kind = checkout.metadata?.product;
  if (checkout.status !== "completed" || checkout.order?.status !== "paid" || !isProductKind(kind)) return null;
  // CREEM calls its live mode "prod".
  if (checkout.mode && checkout.mode !== (target.mode === "live" ? "prod" : "test")) return null;

  const now = (deps.now ?? (() => new Date()))();
  const base = {
    mode: target.mode,
    checkoutId,
    paidAt: now.toISOString(),
    amountCents: checkout.order.amount_paid ?? checkout.order.amount ?? PRICES[kind].cents,
  };
  let order: Order;
  if (kind === "pass") {
    const email = typeof checkout.customer === "object" ? checkout.customer?.email : undefined;
    order = {
      ...base,
      kind,
      validUntil: new Date(now.getTime() + PASS_DAYS * 86400_000).toISOString(),
      code: passCodeFor(checkoutId, target.apiKey),
      auroraEmail: email && ticked(checkout.custom_fields, AURORA_FIELD) ? email : undefined,
    };
    await kv.setCached(passKey(target.mode, order.code!), JSON.stringify(order), KEEP_SECONDS);
  } else {
    const m = checkout.metadata ?? {};
    const doorId = String(m.doorId ?? "");
    if (!doorId) return null;
    order = {
      ...base,
      kind,
      validUntil: `${LISTING_ENDS}T23:59:59+02:00`,
      doorId,
      bookingLink: String(m.bookingLink ?? "") || undefined,
      phone: String(m.phone ?? "") || undefined,
    };
    await kv.setCached(listingKey(target.mode, doorId), JSON.stringify(order), KEEP_SECONDS);
  }
  order = OrderSchema.parse(JSON.parse(JSON.stringify(order)));
  // The index first, the order record last: the record means "done", so a write that fails half way is finished
  // by the next call (CREEM's webhook or the thanks page), never skipped because the record already exists.
  await addToList(kv, listKey(target.mode, kind), indexed(order)!);
  await kv.setCached(orderKey(target.mode, checkoutId), JSON.stringify(order), KEEP_SECONDS);
  console.log(`[pay ${target.mode}] order ${kind} from checkout ${checkoutId.slice(0, 10)} stored`);
  return order;
}
