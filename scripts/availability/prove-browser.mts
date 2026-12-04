// Runs one read only browser visit on a real boat machine and prints what came back.
// node --env-file-if-exists=.env.local --import tsx scripts/availability/prove-browser.mts [businessId] [offer] [date] [people] [screenshot path]
import { writeFile } from "node:fs/promises";
import { readPageOnBoat } from "../../browser/boat/read-visit";
import { getBoat } from "../../browser/boat/machines";
import { runBrowserCheck } from "@/availability/browser-check";
import { checkIdFor } from "@/availability/check";
import { operatorFor, pickProduct } from "@/availability/operators";

const [businessId = "door-sunnysafari-fi", offer = "chasing aurora with photographer", date = "2026-12-09", peopleArg = "2", shot = ""] = process.argv.slice(2);
const people = Number(peopleArg);
const op = operatorFor(businessId)!;
const product = pickProduct(op, offer, date)!;
const mem = new Map<string, string>();
const store = { getCached: async (k: string) => mem.get(k) ?? null, setCached: async (k: string, v: string) => void mem.set(k, v) };
const checkId = checkIdFor(businessId, String(product.id), date, people);
let visitSeen: unknown;
const out = await runBrowserCheck(
  { status: "checking", checkId, businessId, businessName: op.name, system: "Bokun", offer: { id: String(product.id), name: product.title }, date, people, available: null, times: [], note: "checking" },
  "https://findland.app",
  {
    store,
    now: () => new Date(),
    read: async (input) => {
      const v = await readPageOnBoat(input);
      visitSeen = { ...v, captured: Object.keys(v.captured), screenshot: v.screenshot?.length, text: v.text?.slice(0, 600) };
      return v;
    },
  },
);
console.log(JSON.stringify(visitSeen, null, 1));
console.log(JSON.stringify(out, null, 1));
const png = mem.get(`avail:shot:${checkId}`);
if (png && shot) await writeFile(shot, Buffer.from(png, "base64"));
console.log("machines left:", (await getBoat().list()).filter((m) => m.state !== "deleted").length);
