import { readFileSync } from "node:fs";
import { parseMet } from "@/spot/cloud";
import { auroraSpot, type SpotArgs, type SpotDeps } from "@/spot/tool";

// Local check only: the eight starting points. 1 to 6 on live feeds, 7 and 8 on recorded data.
const met = parseMet(JSON.parse(readFileSync("src/spot/fixtures/met-spot-2026-12-04.json", "utf8")));
const recorded = (now: string): Partial<SpotDeps> => ({
  now: () => Date.parse(now),
  load: async () => {
    throw new Error("recorded run: aurora feeds not recorded");
  },
  weather: async () => ({ met: { hours: met, source: "MET Norway, Locationforecast (recorded 4 Dec 2026)", sourceUrl: "x", licence: "CC BY 4.0", readAt: "2026-12-04T10:30:00Z", coversTo: "2026-12-14" }, fmi: null }),
});
const RUNS: { name: string; args: SpotArgs; deps?: Partial<SpotDeps> }[] = [
  { name: "1 city centre hotel, no car", args: { near: "Scandic Rovaniemi City", hasCar: false } },
  { name: "2 Santa Claus Village, with car", args: { near: "Santa Claus Village", hasCar: true } },
  { name: "3 the airport, no car", args: { near: "the airport", hasCar: false } },
  { name: "4 Ounasvaara, with car", args: { near: "Ounasvaara", hasCar: true } },
  { name: "5 a cabin 20 km out (66.62, 25.45), with car", args: { lat: 66.62, lng: 25.45, hasCar: true } },
  { name: "6 the same cabin, no car, walks 60 min", args: { lat: 66.62, lng: 25.45, hasCar: false, onFoot: 60 } },
  { name: "7 clear night (recorded, 6 Dec evening), railway station, car", args: { near: "the railway station", hasCar: true, when: "2026-12-06" }, deps: recorded("2026-12-06T14:30:00Z") },
  { name: "8 cloudy night (recorded, 4 Dec), railway station, car", args: { near: "the railway station", hasCar: true, when: "2026-12-04" }, deps: recorded("2026-12-04T15:00:00Z") },
];
async function main() {
  const only = process.argv[2] ? Number(process.argv[2]) : 0;
  for (const [i, r] of RUNS.entries()) {
    if (only && only !== i + 1) continue;
    const t0 = Date.now();
    const a: any = await auroraSpot(r.args, undefined, r.deps);
    console.log(`\n### ${r.name}  (${Date.now() - t0} ms)`);
    console.log(`headline: ${a.headline}`);
    console.log(`location: ${a.locationUsed.howExact}${a.locationUsed.note ? " | " + a.locationUsed.note : ""}`);
    for (const p of a.places)
      console.log(
        `  ${p.rank}. ${p.name} (${p.kind}) ${p.distanceKm} km ${p.directionFromYou}; foot ${p.travel.walk?.minutes ?? "-"} min, car ${p.travel.car.minutes} min; ${p.darkness.words} (${p.darkness.score}); cloud ${p.bestWindow ? p.bestWindow.cloudPercent + "% " + p.bestWindow.from + "-" + p.bestWindow.to : "not read"}; north horizon ${p.view.northHorizonDegrees ?? "?"}°`,
      );
    if (a.askUser) console.log(`askUser: ${a.askUser}`);
  }
}
main();
