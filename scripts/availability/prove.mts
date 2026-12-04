// Runs check_availability for real against operators' booking systems and prints one table row each.
// pnpm dlx tsx scripts/availability/prove.mts [date] [people]
import { checkAvailability } from "@/availability/check";

const date = process.argv[2] ?? "2026-12-06";
const people = Number(process.argv[3] ?? 2);
const CASES: [string, string][] = [
  ["door-beyondarctic-com", "northern lights photography small group tour"],
  ["door-sunnysafari-fi", "chasing aurora with photographer"],
  ["door-yoganature-fi", "husky sled ride"],
  ["door-porofarmi-fi", "reindeer farm visit with safari"],
  ["door-snowride-lapland-com", "snowmobile safari"],
  ["door-auroraemotion-com", "snowmobile safari"],
];
console.log("| Operator | System | Date, people | What came back | Seconds |\n|---|---|---|---|---|");
for (const [businessId, offer] of CASES) {
  const r = await checkAvailability({ businessId, date, people, offer });
  const price = r.pricePerPerson !== undefined ? ` €${r.pricePerPerson} each, €${r.total} total.` : "";
  console.log(`| ${r.businessName} | ${r.system ?? "-"} | ${date}, ${people} | ${r.status}: "${r.offer?.name ?? ""}". ${r.note}${price} ${r.bookingUrl ?? ""} | ${r.seconds?.toFixed(1) ?? "-"} |`);
  if (process.env.FULL) console.log(JSON.stringify(r, null, 1));
}
