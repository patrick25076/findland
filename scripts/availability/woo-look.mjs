// Looks at WooCommerce style shops: does a product page show dated availability that can be read without
// adding to a cart? Reads the home page and one product page per shop, GET only, 2 seconds apart, and prints
// which booking add-on the page carries.
// node scripts/availability/woo-look.mjs <home page> [<home page> ...]
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000), redirect: "follow" });
    const t = await res.text();
    await sleep(2000);
    return res.ok ? t : "";
  } catch {
    await sleep(2000);
    return "";
  }
};
const MARKS = {
  "WooCommerce Bookings": /wc-bookings|wc_bookings|woocommerce-bookings/i,
  "YITH Booking": /yith-wcbk|yith_wcbk|yith-booking/i,
  "Booking & Appointment (Tyche)": /bkap|woocommerce-booking\//i,
  "WooTours / ExThemes": /wootour|exwt/i,
  "Amelia": /amelia/i,
  "Bookly": /bookly/i,
  "PluginHive bookings": /ph-booking|phive/i,
  "date field only": /input[^>]+type="date"|datepicker/i,
  "Bokun": /bokun/i,
  "FareHarbor": /fareharbor/i,
  "Johku": /johku/i,
};
for (const home of process.argv.slice(2)) {
  const h = await get(home);
  const origin = new URL(home).origin;
  const links = [...new Set([...h.matchAll(/href="([^"]*\/(?:product|tuote|tour|tours|safari|activity|activities)\/[^"#?]+)"/gi)].map((m) => new URL(m[1], origin).href))].filter((u) => u.startsWith(origin));
  const page = links[0] ? await get(links[0]) : "";
  const found = Object.entries(MARKS).filter(([, re]) => re.test(page) || re.test(h)).map(([k]) => k);
  const cart = /add[-_]to[-_]cart|single_add_to_cart_button/i.test(page);
  console.log(`${new URL(home).hostname} | home ${h.length} bytes | product pages found ${links.length} | looked at ${links[0] ?? "-"} | marks: ${found.join(", ") || "none"} | add to cart button: ${cart}`);
}
