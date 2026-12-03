// Proof for task b1: build real doors and print each fact with its source.
// Run: pnpm dlx tsx --env-file=.env.local src/doors/prove.ts "business one" "business two" ...
import { KeenableDoorBuilder } from "@/doors/keenable-door-builder";

const inputs = process.argv.slice(2);
const builder = new KeenableDoorBuilder();

async function main() {
  for (const input of inputs) {
    const started = performance.now();
    try {
      const door = await builder.build(input);
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      console.log(`\n=== ${input} -> ${door.name} (${door.website}) in ${seconds}s`);
      console.log(`booking: ${door.bookingMethod} | phone: ${door.phone ?? "not found"} | email: ${door.email ?? "not found"}`);
      console.log(`hours: ${door.hours ?? "not found"} | offers: ${door.offers.length}`);
      for (const f of door.facts) console.log(`  ${f.about.padEnd(13)} ${f.value.slice(0, 90)}  <- ${f.sourceUrl}`);
    } catch (err) {
      console.log(`\n=== ${input} FAILED: ${(err as Error).message}`);
    }
}
}

main();
