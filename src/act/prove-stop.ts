// A run on a real site up to the stop, and never past it: this script holds no code that sends a yes.
// It fills the form, reads the last page, keeps the pictures, then cancels the run and deletes the machine.
// The site must be on the approved list of this one command:
//   ACT_ALLOWED_SITES=huskypoint.fi node --env-file-if-exists=.env.local --import tsx src/act/prove-stop.ts [YYYY-MM-DD]
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Door } from "@/contracts/door";
import { actMachines, driveToTheStop, finish, sendCmd } from "@/act/drive";
import { targetFor } from "@/act/recipes";
import { siteVerdict } from "@/act/rules";
import { getMeta, getRemote, getShot, saveMeta, statusOf, type RunMeta } from "@/act/run";

const date = process.argv[2] ?? "2026-12-09";
const outRoot = process.env.ACT_PROVE_OUT ?? "/tmp/act-prove";
const guest = { name: "Test Guest", email: "test@findland.app", phone: "+358 40 000 0000", hotel: "Arctic City Hotel", notes: "This is a test by the Findland team. Please ignore." };
const door: Door = { id: "door-huskypoint-fi", name: "Huskypoint", town: "Rovaniemi", website: "https://huskypoint.fi/en/booking/", offers: [{ name: "Husky Favorite" }], bookingMethod: "form", status: "unclaimed", facts: [] };
const machines = actMachines();

async function main() {
  const t0 = Date.now();
  const target = targetFor(door, { offer: "Husky Favorite", date, time: "10:00", people: 3 });
  if (!target) throw new Error("no recipe");
  const verdict = siteVerdict(target.url);
  if (!verdict.ok) throw new Error(verdict.why);
  const id = `run_${randomBytes(16).toString("hex")}`;
  const meta: RunMeta = {
    id,
    createdAt: new Date().toISOString(),
    key: target.key,
    own: false,
    doorId: door.id,
    operator: target.operator,
    tour: target.tour,
    site: verdict.host,
    date,
    time: "10:00",
    people: 3,
    pricePerPerson: target.pricePerPerson,
    kick: randomBytes(16).toString("hex"),
    confirmToken: randomBytes(16).toString("hex"),
    started: false,
    cancelled: false,
    ended: false,
  };
  await saveMeta(meta);
  const dateWords = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  await driveToTheStop(meta, target, guest, { date, dateWords, time: "10:00", people: 3 }, machines);
  const m = (await getMeta(id))!;
  const remote = await getRemote(id);
  const status = statusOf(m, remote);
  console.log(`${id}: ${status} after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const s of remote?.steps ?? []) console.log(`   ${String(s.t).padStart(5)} s  ${s.text}`);
  if (remote?.reason) console.log(`   reason: ${remote.reason}`);
  if (remote?.summary) console.log(`   summary: ${JSON.stringify(remote.summary)}`);
  const outDir = path.join(outRoot, id);
  await mkdir(outDir, { recursive: true });
  for (const name of ["review", "latest", ...(remote?.steps ?? []).flatMap((s) => (s.shot ? [s.shot] : []))]) {
    const data = await getShot(id, name);
    if (data) await writeFile(path.join(outDir, `${name}.jpg`), data);
  }
  // The end of every run of this script: stop. Nothing was sent.
  if (m.machineId && !m.ended) await sendCmd(m, { do: "cancel" }, machines).catch(() => {});
  await saveMeta({ ...((await getMeta(id)) ?? m), cancelled: true });
  await finish((await getMeta(id))!, machines);
  console.log("pictures:", outDir, "pressed:", Boolean(remote?.pressed), "machines left:", (await machines.list()).filter((x) => x.state !== "archived").length);
}
void main().then(() => process.exit(0));
