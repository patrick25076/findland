// The rules a booking run keeps inside the browser. These functions run in two places: in our own process
// (tests, and before a machine is started) and inside the boat machine, where act-remote.ts sends their
// source. So each one uses nothing but its arguments.

export type ActField = {
  tag: string;
  type?: string;
  name?: string;
  id?: string;
  autocomplete?: string;
  placeholder?: string;
  label?: string;
};

/** Why the browser may not type into this field, or null when it may. A card, a password and a one time code are never typed. */
export function blockedField(f: ActField): string | null {
  const type = (f.type || "").toLowerCase();
  const auto = (f.autocomplete || "").toLowerCase();
  if (type === "password" || auto.includes("password")) return "a password field";
  if (auto.includes("one-time-code")) return "a field for a one time code";
  if (auto.startsWith("cc-") || auto.includes(" cc-")) return "a card field";
  const hints = [f.name, f.id, f.placeholder, f.label].map((v) => (v || "").toLowerCase()).join(" | ");
  const card = /card ?(number|no\b|holder)|cardnumber|card-number|card_number|credit ?card|debit ?card|\bcvc\b|\bcvv\b|\bcsc\b|security code|expiry|expiration|exp-?(month|year|date)|\biban\b|kortin ?numero|luottokortti/;
  if (card.test(hints)) return "a card field";
  if (/password|passcode|salasana/.test(hints)) return "a password field";
  if (/one[- ]time|verification code|otp\b|2fa|two[- ]step|vahvistuskoodi/.test(hints)) return "a field for a one time code";
  return null;
}

/** What stops a run on a page: selectors for a bot check, a login wall, a two step code and a card form. */
export const ACT_BLOCKERS = {
  captcha:
    'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], iframe[src*="datadome"], iframe[src*="perimeterx"], iframe[src*="arkoselabs"], ' +
    '.g-recaptcha, .h-captcha, .cf-turnstile, #px-captcha, [name="g-recaptcha-response"], [name="cf-turnstile-response"]',
  login: 'input[type="password"]',
  code: 'input[autocomplete="one-time-code"]',
  card:
    'input[autocomplete^="cc-"], input[name*="cardnumber" i], input[name*="card_number" i], input[name*="card-number" i], input[name*="cvc" i], input[name*="cvv" i], ' +
    'iframe[src*="js.stripe.com"], iframe[name*="card" i], iframe[title*="card" i], iframe[src*="adyen"], iframe[src*="checkout.com"], iframe[src*="paytrail"], iframe[src*="braintree"]',
} as const;

export const ACT_BLOCKER_WORDS: Record<keyof typeof ACT_BLOCKERS, string> = {
  captcha: "The page asks to prove a human is there (a bot check). We do not solve those",
  login: "The page asks for a login. We never type a password",
  code: "The page asks for a one time code",
  card: "The page asks for a card number. We never type or read a card",
};

export type FreeTerms = { found: boolean; quotes: string[]; against: string[] };

/**
 * Looks on a page for the wording that makes a booking safe to send: free cancellation, reserve now and pay
 * later, pay at the property or on arrival. quotes are the page's own sentences, word for word. against are
 * sentences that say the opposite (non refundable). found is true only with a quote and nothing against it.
 */
export function freeTerms(pageText: string): FreeTerms {
  const lines = pageText
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZÅÄÖ0-9"])/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 8);
  const good =
    /free cancell?ation|cancel(l?ation)?( is)? (for )?free|cancel free of charge|free of charge.{0,40}cancel|full refund|reserve now.{0,30}pay later|book now.{0,30}pay later|pay later|pay at the property|pay at property|pay on arrival|pay on site|no prepayment|no deposit|pay nothing (today|now)|maksuton peruutus|ilmainen peruutus|maksu paikan päällä/i;
  const bad = /non[- ]?refundable|no free cancell?ation|not refundable|no refunds?\b|cannot be cancell?ed|can ?not be cancell?ed|ei peruutusoikeutta/i;
  const quotes: string[] = [];
  const against: string[] = [];
  // "Free cancellation is not available" has the good words and means the opposite.
  const negated = /(^|[^\p{L}])(not|never|unavailable|isn't|cannot|can't|ei)([^\p{L}]|$)/iu;
  for (const long of lines) {
    const line = long.slice(0, 400);
    if (bad.test(long) || (good.test(long) && negated.test(long))) {
      if (!against.includes(line) && against.length < 3) against.push(line);
    } else if (long.length <= 400 && good.test(line)) {
      if (!quotes.includes(line) && quotes.length < 4) quotes.push(line);
    }
  }
  return { found: quotes.length > 0 && against.length === 0, quotes, against };
}

/** True when the visible words of the final button are the ones the recipe expects. The final click needs this. */
export function isExpectedFinal(buttonText: string, expected: string): boolean {
  const clean = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return clean(buttonText).length > 0 && clean(buttonText).includes(clean(expected));
}

/** A step text with every guest detail taken out, so no log line can hold one. */
export function withoutGuest(text: string, guestValues: string[]): string {
  let out = text;
  for (const v of guestValues) {
    const value = (v || "").trim();
    if (value.length < 2) continue;
    out = out.split(value).join("[guest detail]");
  }
  return out;
}

/** True when a button's words say it sends, pays or confirms. A model may never choose such a button. */
export function riskyClick(words: string): boolean {
  return /(^|[^\p{L}])(pay|buy|purchase|confirm|complete|place order|order now|book now|book|reserve|send|submit|checkout|check out|sign in|log in|maksa|osta|tilaa|vahvista|lähetä|varaa|kirjaudu)([^\p{L}]|$)/iu.test(words);
}
