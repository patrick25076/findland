// Proof that the usage counters work on the real store, on a test day that no page reads.
// Run: pnpm dlx tsx --env-file-if-exists=.env.local src/stats/proof.ts
import { callerHash, readUsage, recordCall } from "@/stats/usage";

const DAY = `test-${Date.now()}`;

async function main() {
  const a = await callerHash("203.0.113.7", "ChatGPT", DAY);
  const b = await callerHash("203.0.113.8", "Claude", DAY);
  await recordCall("find_businesses", a, "ChatGPT", DAY);
  await recordCall("find_businesses", a, "ChatGPT", DAY);
  await recordCall("request_booking", b, "Claude", DAY);
  await recordCall("get_door", null, "other", DAY);
  const u = await readUsage(DAY);
  console.log(JSON.stringify(u));
  const ok = u.calls === 3 && u.callers === 2 && u.byTool.find_businesses === 2 && u.byClient.ChatGPT === 2 && u.byClient.Claude === 1 && u.byClient.other === 1 && u.unmarked === 0;
  console.log(ok ? `PASS on ${u.shared ? "the shared store" : "memory"}` : "FAIL");
  process.exit(ok ? 0 : 1);
}
main();
