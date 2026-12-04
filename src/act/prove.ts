// Proof on a real boat machine, against our own demo farm page only (no real business):
//   node --env-file-if-exists=.env.local --import tsx src/act/prove.ts [runs] [--no-confirm] [--warm]
// --warm switches the warm machine on first (and off at the end), to time a run that starts from it.
// Each run: start, fill, stop on the last page, then confirm and read the confirmation.
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { huskyDoorFixed } from "@/demo-husky/farm";
import { actMachines, driveToTheStop, finish, sendCmd, watch } from "@/act/drive";
import { setWarm } from "@/act/warm";
import { targetFor } from "@/act/recipes";
import { siteVerdict } from "@/act/rules";
import { getMeta, getRemote, getShot, saveMeta, statusOf, type RunMeta } from "@/act/run";

const runs = Number(process.argv[2]) || 1;
const confirm = !process.argv.includes("--no-confirm");
const warm = process.argv.includes("--warm");
// The demo path: Saturday 13 February 2027, 2 adults, the husky safari.
const DATE = "2027-02-13";
const DATE_WORDS = "Saturday 13 February";
const PEOPLE = 2;
const outRoot = process.env.ACT_PROVE_OUT ?? "/tmp/act-prove";
const guest = { name: "Test Guest Findland", phone: "+358 40 000 0000", notes: "This is a test by the Findland team" };
const machines = actMachines();
const results: Record<string, unknown>[] = [];

async function main() {
if (warm) {
  const t = Date.now();
  const w = await setWarm(true, machines);
  console.log(`warm machine: ${JSON.stringify(w)} after ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
for (let n = 1; n <= runs; n++) {
  const t0 = Date.now();
  const door = huskyDoorFixed();
  const target = targetFor(door, { offer: "husky safari", date: DATE, time: "14:00", people: PEOPLE })!;
  const verdict = siteVerdict(target.url);
  if (!verdict.ok || !verdict.own) throw new Error("the proof only runs on our own demo page");
  const id = `run_${randomBytes(16).toString("hex")}`;
  const meta: RunMeta = {
    id,
    createdAt: new Date().toISOString(),
    key: target.key,
    own: true,
    doorId: door.id,
    operator: target.operator,
    tour: target.tour,
    site: verdict.host,
    date: DATE,
    time: "14:00",
    people: PEOPLE,
    pricePerPerson: target.pricePerPerson,
    kick: randomBytes(16).toString("hex"),
    confirmToken: randomBytes(16).toString("hex"),
    started: false,
    cancelled: false,
    ended: false,
  };
  await saveMeta(meta);
  await driveToTheStop(meta, target, guest, { date: DATE, dateWords: DATE_WORDS, time: "14:00", people: PEOPLE }, machines);
  let m = (await getMeta(id))!;
  let remote = await getRemote(id);
  const toStop = Date.now() - t0;
  const stopStatus = statusOf(m, remote);
  console.log(`run ${n} ${id}: ${stopStatus} after ${(toStop / 1000).toFixed(1)} s`);
  for (const s of remote?.steps ?? []) console.log(`   ${String(s.t).padStart(5)} s  ${s.text}`);
  if (remote?.reason) console.log(`   reason: ${remote.reason}`);
  if (remote?.summary) console.log(`   summary: ${JSON.stringify(remote.summary)}`);
  let toBooked: number | null = null;
  if (stopStatus === "needs_your_yes" && confirm) {
    const t1 = Date.now();
    await sendCmd(m, { do: "confirm", token: m.confirmToken, acceptNoFreeCancellation: false }, machines);
    await watch(id, ["needs_your_yes", "confirming"], 60_000, machines);
    toBooked = Date.now() - t1;
    m = (await getMeta(id))!;
    remote = await getRemote(id);
    console.log(`   after the yes: ${statusOf(m, remote)} in ${(toBooked / 1000).toFixed(1)} s`);
    if (remote?.confirmation) console.log(`   confirmation: ${JSON.stringify(remote.confirmation).slice(0, 400)}`);
    if (m.credit) console.log(`   credit: ${m.credit.note}`);
  }
  const outDir = path.join(outRoot, id);
  await mkdir(outDir, { recursive: true });
  const shots: string[] = [];
  for (const name of ["review", "confirmation", "latest", ...(remote?.steps ?? []).flatMap((s) => (s.shot ? [s.shot] : []))]) {
    const data = await getShot(id, name);
    if (data) {
      await writeFile(path.join(outDir, `${name}.jpg`), data);
      shots.push(name);
    }
  }
  await finish((await getMeta(id))!, machines);
  results.push({ n, id, stop: stopStatus, toStopS: toStop / 1000, end: statusOf((await getMeta(id))!, await getRemote(id)), toBookedS: toBooked && toBooked / 1000, shots: shots.length });
}
if (warm) await setWarm(false, machines);
console.table(results);
console.log("out:", outRoot, "machines left:", (await machines.list()).filter((x) => x.state !== "archived").length);
}
void main().then(() => process.exit(0));
