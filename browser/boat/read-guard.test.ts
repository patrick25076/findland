// Run: pnpm dlx tsx --test browser/boat/read-guard.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_FORM_URL } from "./driver";
import { fakeBoat } from "./machines";
import { READ_RULES, blockedAction, blockedRequest, type ReadAction } from "./read-guard";
import { READ_ONLY_HOSTS, mayRead, readPageOnBoat, remoteScript } from "./read-visit";

const click = (target: ReadAction["target"]): ReadAction => ({ do: "click", target });
const rules = { ...READ_RULES, readPosts: ["^https://widgets\\.bokun\\.io/widgets/[0-9a-f-]+/activity/\\d+/(-1|\\d{4})/(-1|\\d{1,2})\\?"] };

test("typing is never allowed, into any field", () => {
  for (const verb of ["type", "fill", "press", "select", "upload", "submit", "evaluate"]) {
    assert.match(blockedAction({ do: verb, target: { tag: "INPUT", type: "text", name: "date" } }, rules)!, /not allowed/);
  }
});

test("blocked: clicking into name, email, phone and card fields", () => {
  const fields: ReadAction["target"][] = [
    { tag: "INPUT", type: "text", name: "firstName" },
    { tag: "INPUT", type: "text", placeholder: "Full name" },
    { tag: "INPUT", type: "email", name: "email" },
    { tag: "INPUT", type: "tel", name: "phone" },
    { tag: "INPUT", type: "text", name: "cardnumber", label: "Card number" },
    { tag: "INPUT", type: "", id: "cc-number" },
    { tag: "INPUT", type: "password", name: "password" },
    { tag: "TEXTAREA", name: "message" },
    { tag: "DIV", editable: true },
    { tag: "SELECT", name: "phone-country" },
    { tag: "INPUT", type: "checkbox", name: "newsletter-email" },
  ];
  for (const f of fields) assert.ok(blockedAction(click(f), rules), JSON.stringify(f));
});

test("blocked: pay, buy, confirm, submit order, add to cart, checkout, book now, continue, sign in", () => {
  const texts = [
    "Pay", "Pay now", "Buy", "Buy tickets", "Confirm", "Confirm booking", "Submit order", "Place order", "Submit",
    "Add to cart", "ADD TO CART", "Add to basket", "Checkout", "Go to checkout", "Book now", "Book", "Reserve",
    "Continue", "Continue to payment", "Proceed", "Sign in", "Log in", "Create account", "Complete purchase",
    "Send", "Apply", "Varaa", "Maksa", "Lisää ostoskoriin", "Vahvista tilaus",
  ];
  for (const text of texts) {
    assert.ok(blockedAction(click({ tag: "BUTTON", type: "button", text }), rules), text);
    assert.ok(blockedAction(click({ tag: "A", label: text }), rules), `label ${text}`);
  }
  assert.ok(blockedAction(click({ tag: "BUTTON", type: "submit", text: "OK", inForm: true }), rules));
  assert.ok(blockedAction(click({ tag: "INPUT", type: "submit" }), rules));
  assert.ok(blockedAction(click({ tag: "A", text: "Next", href: "https://widgets.bokun.io/online-sales/x/checkout" }), rules));
  assert.ok(blockedAction(click({ tag: "A", text: "", href: "/cart" }), rules));
});

test("blocked: a button with no type inside a form, because the browser would submit the form", () => {
  assert.equal(blockedAction({ do: "click", target: { tag: "BUTTON", type: "", text: "15", inForm: true, submits: true } }, READ_RULES), "a submit button");
  assert.equal(blockedAction({ do: "click", target: { tag: "BUTTON", type: "", text: "15", inForm: false, submits: false } }, READ_RULES), null);
});

test("allowed: a day, a time, plus and minus people, next month, back to the calendar", () => {
  const ok: ReadAction["target"][] = [
    { tag: "BUTTON", type: "button", text: "9\n€159.00" },
    { tag: "BUTTON", type: "button", text: "20:00" },
    { tag: "BUTTON", type: "button", text: "" },
    { tag: "BUTTON", type: "button", label: "Go forward 1 month" },
    { tag: "A", text: "Back to calendar" },
    { tag: "DIV", text: "Booking Summary" },
  ];
  for (const t of ok) assert.equal(blockedAction(click(t), rules), null, JSON.stringify(t));
});

test("requests: reads pass, the page's own calendar read passes, every other write is stopped", () => {
  const b = "https://widgets.bokun.io/widgets/55074cab-228d-4d58-9339-f6357ea6380b";
  assert.equal(blockedRequest("GET", `${b}/activity/214278?availabilityRequired=1`, rules), null);
  assert.equal(blockedRequest("POST", `${b}/activity/214278/2026/12?currency=EUR`, rules), null);
  assert.equal(blockedRequest("POST", `${b}/activity/214278/-1/-1?currency=EUR`, rules), null);
  for (const [m, u] of [
    ["POST", `${b}/shoppingCart?currency=EUR`],
    ["POST", `${b}/shoppingCart/activity/add`],
    ["POST", `${b}/checkout`],
    ["PUT", `${b}/activity/214278/2026/12?x=1`],
    ["DELETE", `${b}/shoppingCart`],
    ["POST", "https://api2.amplitude.com/2/httpapi"],
    ["POST", "https://example.com/activity/214278/2026/12?"],
  ]) {
    assert.ok(blockedRequest(m, u, rules), `${m} ${u}`);
  }
  // With no calendar read listed, no write at all leaves.
  assert.ok(blockedRequest("POST", `${b}/activity/214278/2026/12?currency=EUR`, READ_RULES));
});

test("the read list is separate from the forms we fill: our forms are not on it, booking pages are not fillable", () => {
  assert.ok(!READ_ONLY_HOSTS.includes("findland.app"));
  assert.equal(mayRead(DEMO_FORM_URL), false);
  assert.equal(mayRead("https://widgets.bokun.io/online-sales/x/experience-calendar/1"), true);
  assert.equal(mayRead("http://widgets.bokun.io/online-sales/x/experience-calendar/1"), false);
  assert.equal(mayRead("https://widgets.bokun.io.evil.example/x"), false);
  assert.equal(mayRead("https://www.sunnysafari.fi/"), false);
});

test("the driver starts no machine for a page off the list or a step that is not a click", async () => {
  const machines = fakeBoat();
  const job = { url: "https://widgets.bokun.io/online-sales/x/experience-calendar/1", steps: [], capture: [], readPosts: [] };
  const off = await readPageOnBoat({ id: "t1", machines, job: { ...job, url: "https://example.com/book" } });
  assert.equal(off.status, "stopped");
  const typed = await readPageOnBoat({ id: "t2", machines, job: { ...job, steps: [{ do: "fill" as "click", selector: "input[name=email]", why: "x" }] } });
  assert.equal(typed.status, "stopped");
  assert.match(typed.reason!, /not allowed/);
  assert.equal((await machines.list()).length, 0);
});

test("the script sent to the machine carries the guard and has no way to type or submit", () => {
  const js = remoteScript();
  assert.match(js, /const blockedAction = /);
  assert.match(js, /const blockedRequest = /);
  for (const banned of [".fill(", ".type(", ".pressSequentially(", ".press(", "keyboard", ".selectOption(", ".setInputFiles(", ".check(", "requestSubmit", ".submit("]) {
    assert.ok(!js.includes(banned), banned);
  }
  // Every click in it goes through the one guarded function.
  assert.equal(js.split(".click(").length - 1, 1);
});
