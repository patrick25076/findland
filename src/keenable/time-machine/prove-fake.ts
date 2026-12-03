// The same calls on the fake time machine, no network. Run: pnpm dlx tsx src/keenable/time-machine/prove-fake.ts
import { huskyFarm } from "@/fakes/husky-farm";
import { MemoryRedis } from "@/store/redis-client";
import { claimContacts } from "@/keenable/time-machine/claim-check";
import { recordReceipt, whatThePageSaid } from "@/keenable/time-machine/receipt";
import { FakeTimeMachine } from "@/keenable/time-machine/time-machine";
import { trustForDoor } from "@/keenable/time-machine/trust";

async function main() {
  const tm = new FakeTimeMachine();
  const db = new MemoryRedis();
  console.log("trust:", (await trustForDoor(huskyFarm, tm))?.line);
  console.log("claim:", (await claimContacts(huskyFarm, new Date("2026-12-03T12:00:00Z"), tm)).checks);
  await recordReceipt("b-1", [`${huskyFarm.website}/safaris`, huskyFarm.website!], "2026-12-03T12:00:00Z", { tm, db });
  console.log("receipt:", await whatThePageSaid("b-1", { tm, db }));
}

main();
