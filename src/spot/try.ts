import { auroraSpot } from "@/spot/tool";

// Local check only: pnpm dlx tsx src/spot/try.ts '{"near":"Hotel Santa Claus","hasCar":false}' [full]
async function main() {
  const args = JSON.parse(process.argv[2] ?? "{}");
  const t0 = Date.now();
  const r: any = await auroraSpot(args, args.hint);
  console.log(`--- ${Date.now() - t0} ms`);
  console.log(r.headline, "\n", JSON.stringify(r.locationUsed));
  for (const p of r.places) {
    console.log(p.rank, p.name, p.kind, p.distanceKm, "km", JSON.stringify(p.bestWindow), p.darkness.words, "walk", p.travel.walk?.minutes, "car", p.travel.car.minutes);
    console.log("   ", p.why[1]);
    console.log("   ", p.wear.slice(0, 90));
  }
  if (process.argv[3]) console.log(JSON.stringify(r, null, 1).slice(0, 7000));
}
main();
