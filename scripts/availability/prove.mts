// Runs check_availability for real against operators' booking systems and prints one table row each.
// pnpm dlx tsx scripts/availability/prove.mts [date] [people] [bokun|fareharbor|more]
import { checkAvailability, defaultDeps } from "@/availability/check";
import { memoryLimitStore } from "@/availability/limits";

const date = process.argv[2] ?? "2026-12-06";
const people = Number(process.argv[3] ?? 2);
const set = process.argv[4] ?? "bokun";
const SETS: Record<string, [string, string][]> = {
  bokun: [
    ["door-beyondarctic-com", "northern lights photography small group tour"],
    ["door-sunnysafari-fi", "chasing aurora with photographer"],
    ["door-yoganature-fi", "husky sled ride"],
    ["door-porofarmi-fi", "reindeer farm visit with safari"],
    ["door-snowride-lapland-com", "snowmobile safari"],
  ],
  fareharbor: [
    ["door-arcticattitude-com", "husky sledding tour"],
    ["door-laplandwelcome-fi", "northern lights tour"],
    ["door-babahusky-com", "husky"],
    ["door-accesslapland-com", "snowmobile safari"],
    ["door-66arcticadventures-fi", "snowmobile"],
  ],
  full: [
    ["door-santaclausreindeer-fi", "reindeer sleigh ride"],
    ["door-sieriporo-com", "reindeer safari ice fishing"],
    ["door-souloflapland-com", "northern lights"],
    ["door-arcticattitude-com", "5km husky sledding tour"],
    ["door-accesslapland-com", "snowmobile safari 2 hours"],
  ],
  added: [
    ["door-osm-way-638757501", "1 hour snowmobile safari"],
    ["door-arcticgm-com", "rovaniemi northern lights"],
    ["door-osm-node-9191949009", "reindeer sleigh ride"],
    ["door-apukkaresort-fi", "husky"],
  ],
  johku: [
    ["door-reindeerfarmrovaniemi-fi", "reindeer farm visit"],
    ["door-lupland-fi", "snowmobiling adventure 1h"],
    ["door-lupland-fi", "northern lights hunting"],
    ["door-saunaborealis-fi", "winter sauna ice dip"],
    ["door-olleroecolodge-com", "arctic night snowshoe journey"],
  ],
  more: [
    ["door-santaclausreindeer-fi", "reindeer sleigh ride"],
    ["door-huskypark-fi", "husky park visit"],
    ["door-souloflapland-com", "northern lights"],
    ["door-polarmax-fi", "snowmobile safari"],
    ["door-sieriporo-com", "reindeer"],
    ["door-heliostour-fi", "husky safari"],
  ],
};
// The proof does not write to the shared store: its own memory, no browser.
const store = memoryLimitStore();
const deps = { ...defaultDeps(), store, startBrowser: undefined, getDoor: async () => null };

console.log("| Operator | System | Date, people | What came back | Seconds |\n|---|---|---|---|---|");
for (const [businessId, offer] of SETS[set]) {
  const r = await checkAvailability({ businessId, date, people, offer }, deps);
  const price = r.pricePerPerson !== undefined ? ` €${r.pricePerPerson} each, €${r.total} total.` : r.priceNote ? ` ${r.priceNote.split(". ")[0]}.` : "";
  console.log(`| ${r.businessName} | ${r.system ?? "-"} | ${date}, ${people} | ${r.status}: "${r.offer?.name ?? ""}". ${r.note}${price} ${r.bookingUrl ?? ""} | ${r.seconds?.toFixed(1) ?? "-"} |`);
  if (process.env.FULL) console.log(JSON.stringify(r, null, 1));
}
