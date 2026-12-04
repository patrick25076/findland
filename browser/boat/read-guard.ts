// The hard rule for visits to a real business's booking page: the browser only reads.
// It may click to choose a date, a number of people and a time. It never types, never adds to a cart,
// never goes to a checkout, never submits. Both functions here run inside the cloud machine too:
// read-visit.ts sends their source there, so they use nothing but their arguments.

export type ReadAction = {
  // The only verb a read only visit has is "click". Anything else is refused.
  do: string;
  target: {
    tag: string;
    type?: string;
    text?: string;
    label?: string;
    name?: string;
    id?: string;
    placeholder?: string;
    href?: string;
    editable?: boolean;
    inForm?: boolean;
    // A button inside a form with no type set: the browser treats it as a submit button.
    submits?: boolean;
  };
};

export type ReadRules = {
  verbs: string[];
  blockedWords: string[];
  personFields: string[];
  // The only requests other than GET that may leave the page: the calendar reads the page itself makes.
  readPosts: string[];
  blockedPaths: string[];
};

export const READ_RULES: ReadRules = {
  verbs: ["click"],
  blockedWords: [
    "pay", "buy", "purchase", "checkout", "check out", "confirm", "submit", "place order", "order now", "complete",
    "add to cart", "add to basket", "add to bag", "book now", "book", "reserve", "continue", "proceed", "next step",
    "sign in", "log in", "login", "register", "create account", "sign up", "send", "apply", "redeem",
    "maksa", "osta", "tilaa", "vahvista", "lähetä", "varaa", "lisää ostoskoriin", "kassalle", "jatka", "kirjaudu",
  ],
  personFields: [
    "name", "first", "last", "email", "e-mail", "mail", "phone", "tel", "mobile", "card", "cc-", "cvc", "cvv", "iban",
    "address", "street", "zip", "postal", "city", "passport", "birth", "password", "promo", "coupon", "voucher", "gift",
    "nimi", "sähköposti", "puhelin", "osoite", "kortti",
  ],
  readPosts: [],
  blockedPaths: ["cart", "checkout", "basket", "payment", "pay/", "order", "booking", "reserve", "reservation", "customer", "login", "signin", "account", "register", "hold", "lock"],
};

/** Why this action is not allowed on a read only visit, or null when it is. */
export function blockedAction(action: ReadAction, rules: ReadRules): string | null {
  if (!rules.verbs.includes(action.do)) return `"${action.do}" is not allowed on a read only visit: the browser only clicks`;
  const t = action.target;
  const tag = (t.tag || "").toLowerCase();
  const type = (t.type || "").toLowerCase();
  const typing = ["text", "email", "tel", "password", "search", "url", "number", "date", "time", "datetime-local", "month", "week", ""];
  if (tag === "textarea" || t.editable === true || (tag === "input" && typing.includes(type))) return "a field you type into";
  if (tag === "input" && ["submit", "image", "file"].includes(type)) return "a submit control";
  if (tag === "button" && ((type === "submit" && t.inForm !== false) || t.submits === true)) return "a submit button";
  const said = [t.text, t.label, t.name, t.id, t.placeholder].map((v) => (v || "").toLowerCase().replace(/\s+/g, " ").trim());
  const visible = [said[0], said[1]].join(" | ");
  for (const w of rules.blockedWords) {
    const at = visible.search(new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u"));
    if (at >= 0) return `it says "${w}"`;
  }
  const hints = said.join(" | ");
  for (const f of rules.personFields) {
    if ((tag === "input" || tag === "select" || tag === "textarea") && hints.includes(f)) return `a field for a person's details (${f})`;
  }
  const href = (t.href || "").toLowerCase();
  for (const p of rules.blockedPaths) {
    if (href && href.replace(/^https?:\/\/[^/]+/, "").includes(p)) return `it leads to "${p}"`;
  }
  return null;
}

/** Why this request may not leave the page, or null when it may. GET reads pass. Anything else must be a known calendar read. */
export function blockedRequest(method: string, url: string, rules: ReadRules): string | null {
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return null;
  for (const pattern of rules.readPosts) {
    if (m === "POST" && new RegExp(pattern).test(url)) return null;
  }
  return `${m} is a write: only the page's own calendar reads may be sent`;
}
