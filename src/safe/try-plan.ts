// Run: pnpm dlx tsx src/safe/try-plan.ts "husky safari"
// Prints the booking plan of the first real business found, with fakes and the town file. Nothing is sent.
import { findBusinesses, getBooking, requestBooking } from "@/app/api/mcp/tools";

async function main() {
  const query = process.argv[2] ?? "husky safari";
  const found = await findBusinesses({ query, town: "Rovaniemi" });
  console.log(found.businesses.map((b) => `${b.doorId} canBook=${b.canBook} demo=${b.demoBusiness ?? false} method=${b.takesBookingsBy} link=${b.bookingLink?.url ?? "-"}`).join("\n"));
  const real = found.businesses.find((b) => !b.demoBusiness);
  if (!real) return;
  const plan = await requestBooking({ doorId: real.doorId, what: real.offers[0]?.name ?? query, when: "2026-12-05T11:00", partySize: 2, guestName: "Anna" });
  console.log(JSON.stringify(plan, null, 2));
  const again = "bookingId" in plan && plan.bookingId ? await getBooking({ bookingId: plan.bookingId }) : null;
  console.log(`get_booking returns the same plan: ${JSON.stringify(again) === JSON.stringify(plan)}`);
  const demo = found.businesses.find((b) => b.demoBusiness);
  if (demo) console.log(JSON.stringify(await requestBooking({ doorId: demo.doorId, what: "Husky safari", when: "2026-12-05T11:00", partySize: 2, guestName: "Anna" }), null, 2));
}

void main();
