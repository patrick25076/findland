// Run: pnpm dlx tsx --env-file-if-exists=.env.local src/safe/delete-junk.ts [--delete]
// One-off (lead, 4 December): removes the four junk profiles a test search of safe1 saved. Only these four ids.
// Without --delete it only shows what is there.
import { Redis } from "@upstash/redis";
import { redisEnv } from "@/store/redis-client";

const IDS = ["door-trust-datadoghq-com", "door-filer-medicinraadet-dk", "door-codeforces-com", "door-github-com"];

async function main() {
  const env = redisEnv();
  if (!env) throw new Error("no store env: nothing was changed");
  const r = new Redis({ url: env.url, token: env.token, automaticDeserialization: false, signal: () => AbortSignal.timeout(5000) });
  const remove = process.argv.includes("--delete");
  for (const id of IDS) {
    const raw = await r.get<string>(`findland:door:${id}`);
    const inList = await r.sismember("findland:doors", id);
    const bookings = await r.scard(`findland:bookings:door:${id}`);
    const name = raw ? (JSON.parse(raw) as { name?: string; status?: string }) : null;
    console.log(`${id}: ${name ? `"${name.name}", ${name.status}` : "no profile"}, in list ${inList}, bookings ${bookings}`);
    if (!remove) continue;
    if (name && name.status !== "unclaimed") {
      console.log(`  kept: it is ${name.status}, not a junk profile`);
      continue;
    }
    const deleted = await r.del(`findland:door:${id}`);
    const out = await r.srem("findland:doors", id);
    console.log(`  deleted profile ${deleted}, removed from list ${out}`);
  }
}

void main();
