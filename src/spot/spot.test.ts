import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMet, blend, windowCloud, type SpotForecasts } from "./cloud";
import { auroraSpot, hintFromMeta, type SpotDeps } from "./tool";
import { resolveWhere } from "./where";
import { spotData } from "./data";

// Recorded: MET Norway Locationforecast for 66.60, 25.46, read on 4 December 2026 (src/spot/fixtures). The night of 4 December is cloudy
// in it and the evening of 6 December is clear: both real. The aurora feeds are not recorded here, so they are "down" in these tests.
const met = parseMet(JSON.parse(readFileSync("src/spot/fixtures/met-spot-2026-12-04.json", "utf8")));
const forecast = (): SpotForecasts => ({
  met: { hours: met, source: "MET Norway, Locationforecast", sourceUrl: "x", licence: "CC BY 4.0", readAt: "2026-12-04T10:30:00Z", coversTo: "2026-12-14" },
  fmi: null,
});
const deps = (now: string, over: Partial<SpotDeps> = {}): Partial<SpotDeps> => ({
  now: () => Date.parse(now),
  load: async () => {
    throw new Error("down");
  },
  weather: async () => forecast(),
  tours: async () => ({ count: 0, tours: [], whichNights: "", more: "", note: "" }) as never,
  ...over,
});

const CLOUDY = "2026-12-04T15:00:00Z";
const CLEAR = "2026-12-06T14:30:00Z";

test("a cloudy night from recorded data says stay in and keeps the places", async () => {
  const r = await auroraSpot({ near: "Hotel Santa Claus", when: "2026-12-04" }, undefined, deps(CLOUDY));
  assert.equal(r.places.length, 3);
  assert.equal(r.verdict, "stay in");
  assert.match(r.headline, /Stay in/);
  assert.ok(r.places.every((p) => (p.bestWindow?.cloudPercent ?? 0) >= 85));
  assert.ok(r.missing.length > 0, "says the aurora feed was down");
});

test("a clear evening from recorded data says go, with a time and the cloud over the spot", async () => {
  const r = await auroraSpot({ near: "railway station", hasCar: true, when: "2026-12-06" }, undefined, deps(CLEAR));
  assert.match(r.verdict, /go/);
  assert.match(r.headline, /Go (now|at \d\d:\d\d)/);
  const p = r.places[0];
  assert.ok(p.bestWindow && p.bestWindow.cloudPercent < 30, JSON.stringify(p.bestWindow));
  assert.match(p.directionsUrl, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/);
  assert.ok(p.travel.car.minutes > 0 && p.safety.includes("Stay off roads"));
  assert.ok(p.wear.includes("°C"));
});

test("the places are at least 3 km apart and none is a private camp site", async () => {
  const r = await auroraSpot({ near: "airport" }, undefined, deps(CLEAR));
  assert.ok(!r.places.some((p) => p.kind === "camp site"));
  for (const a of r.places) for (const b of r.places) if (a !== b) assert.ok(Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 44) > 2.5);
});

test("without a car the places that are not walkable need a ride, and no lake is called safe to walk on", async () => {
  const r = await auroraSpot({ near: "city centre", hasCar: false, onFoot: 30 }, undefined, deps(CLEAR));
  assert.ok(r.places.every((p) => p.travel.needsRide));
  for (const p of r.places) if (/shore/.test(p.kind)) assert.match(p.safety, /do not step on it/);
  assert.ok(r.notChecked.some((n) => /ice/i.test(n)));
});

test("location: a named hotel, the station, an unknown name, no location, a far away hint, a near hint", async () => {
  const d = await spotData();
  const hotel = resolveWhere({ near: "Scandic Rovaniemi City" }, undefined, d);
  assert.equal(hotel.kind, "named");
  assert.equal(resolveWhere({ near: "the railway station" }, undefined, d).label, "the railway station");
  assert.equal(resolveWhere({ near: "Santa Claus Village" }, undefined, d).label, "Santa Claus Village");
  const unknown = resolveWhere({ near: "Hotel Zzzz" }, undefined, d);
  assert.equal(unknown.kind, "assumed");
  assert.match(unknown.note ?? "", /could not find/);
  assert.match(resolveWhere({}, undefined, d).askUser ?? "", /Ask the user where/);
  const far = resolveWhere({}, { latitude: "60.17", longitude: "24.94", city: "Helsinki" }, d);
  assert.equal(far.kind, "assumed");
  assert.match(far.askUser ?? "", /Helsinki/);
  const near = resolveWhere({}, { latitude: "66.5039", longitude: "25.7294", city: "Rovaniemi" }, d);
  assert.equal(near.kind, "app hint");
  assert.match(near.exactness, /from your app/);
});

test("the hint comes only from openai/userLocation and nothing else of the meta is read", () => {
  const h = hintFromMeta({ "openai/userLocation": { city: "Rovaniemi", latitude: "66.5", longitude: "25.7", timezone: "x" }, "openai/subject": "v1/secret", "openai/userAgent": "UA" });
  assert.deepEqual(h, { city: "Rovaniemi", latitude: "66.5", longitude: "25.7" });
  assert.equal(hintFromMeta({}), undefined);
  assert.equal(hintFromMeta(undefined), undefined);
});

test("an exact position from an app hint is not in the answer finer than 1 km", async () => {
  const r = await auroraSpot({}, { latitude: "66.512345678", longitude: "25.787654321" }, deps(CLEAR));
  const text = JSON.stringify(r);
  assert.ok(!text.includes("66.5123"), "exact latitude leaked");
  assert.ok(!text.includes("25.7876"), "exact longitude leaked");
  assert.equal(r.locationUsed.kind, "app hint");
  assert.equal(r.map.you.lat, 66.51);
});

test("both forecasts down: still three places and it says the cloud was not read", async () => {
  const r = await auroraSpot({ near: "Ounasvaara" }, undefined, deps(CLEAR, { weather: async () => ({ met: null, fmi: null }) }));
  assert.equal(r.places.length, 3);
  assert.match(r.headline, /did not answer/);
  assert.equal(r.verdict, "uncertain");
  assert.ok(r.places.every((p) => p.cloud === null));
});

test("two forecasts that disagree are shown, not hidden", async () => {
  const clearFmi = { ...forecast().met!, hours: met.map((h) => ({ ...h, cloud: 10 })), source: "FMI" };
  const r = await auroraSpot({ near: "city centre", when: "2026-12-04" }, undefined, deps(CLOUDY, { weather: async () => ({ met: forecast().met, fmi: clearFmi }) }));
  assert.equal(r.verdict, "uncertain");
  assert.match(r.headline, /disagree/);
  assert.equal(r.places[0].cloud?.forecastsDisagree, true);
});

test("blend and window", () => {
  const f = forecast();
  const b = blend({ met: f.met, fmi: { ...f.met!, hours: met.map((h) => ({ ...h, cloud: 0 })) } });
  assert.ok(b!.hours[0].cloud <= Math.round(met[0].cloud / 2) + 1);
  const w = windowCloud(f.met!, Date.parse("2026-12-06T14:00:00Z"), Date.parse("2026-12-06T18:00:00Z"), 2);
  assert.ok(w && w.clearest.mean < 10);
});

test("the map has what a card needs", async () => {
  const r = await auroraSpot({ near: "Hotel Santa Claus", hasCar: true }, undefined, deps(CLEAR));
  assert.equal(r.map.places.length, 3);
  assert.ok(r.map.lineToBest && r.map.lineToBest.minutes && r.map.lineToBest.mode === "car");
  assert.equal(r.map.lightPollution.rows.length, 40);
  assert.match(r.map.picture ?? "", /\/api\/spot-map\?/);
});
