// Proof for task a5: the demo path on whatever getServices() hands out.
// Run: pnpm dlx tsx src/services/prove.ts   (add USE_REAL_KEENABLE=1 to build a real door first)
import { HUSKY_FARM_ID } from "@/fakes/husky-farm";
import { createBookingFlow } from "@/flow/booking-flow";
import { getServices, isReal, servicesHealth } from "@/services";

async function main() {
  for (const h of servicesHealth()) console.log(`${h.service.padEnd(12)} ${h.mode} ready=${h.ready}`);
  const s = getServices();

  if (isReal("doorBuilder")) {
    const door = await s.doorBuilder.build("Lapland Hotels Rovaniemi");
    console.log(`real door: ${door.name}, ${door.facts.length} facts, first source ${door.facts[0]?.sourceUrl}`);
  }
  const found = await s.doorBuilder.find("husky safari Rovaniemi");
  console.log(`find: ${found.map((d) => d.name).join(", ")}`);

  const flow = createBookingFlow({ ...s, windowMs: 0 });
  const balance = async () => {
    const w = await s.wallet.balance(HUSKY_FARM_ID);
    return `${w.credits} credits, ${w.held} held`;
  };
  console.log(`wallet before: ${await balance()}`);

  let refused = false;
  for (let i = 0; i < 10 && !refused; i++) {
    let b = await flow.request({
      doorId: HUSKY_FARM_ID,
      what: "Husky safari, 2 hours",
      when: "2026-12-04T10:00:00+02:00",
      partySize: 2,
      guestName: `Guest ${i + 1}`,
      idempotencyKey: `a5-proof-${Date.now()}-${i}`,
    });
    if (b.status === "refused") {
      console.log(`request ${i + 1}: refused (${b.refusedReason}), wallet ${await balance()}`);
      refused = true;
      break;
    }
    b = await flow.answerSaid(b.id, "Yes, that works");
    b = await flow.settle(b.id);
    console.log(`request ${i + 1}: ${b.status}, wallet ${await balance()}`);
  }
  if (!refused) throw new Error("never refused");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
