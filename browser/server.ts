// The form filler: a browser that fills a business's own web form with a booking request while people
// watch. Run: see browser/README.md
import { createReadStream } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";
import { z } from "zod";
import { BookingSchema, type Booking } from "@/contracts/booking";
import { DoorSchema, type Door } from "@/contracts/door";
import { formValues } from "@/owner-channel/form/booking-fields";
import { FillResultSchema, type FillResult } from "@/owner-channel/form/fill-result";
import { getServices } from "@/services";
import { storeStatus } from "@/store/shared";
import { fillForm, warmPlan } from "./fill";
import { plannerMode } from "./plan";

const PORT = Number(process.env.BROWSER_PORT ?? 8788);
const FORM_URL = process.env.FORM_URL ?? "https://findland.app/demo-business/contact";
const ALLOWED_HOST = process.env.FORM_ALLOWED_HOST ?? "findland.app";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out");
const FILES: Record<string, string> = { "before.png": "image/png", "after.png": "image/png", "video.webm": "video/webm" };
const ID = /^[\w-]{1,80}$/;
// When set, only callers that send it may start a fill. Set it whenever the service is on a public address.
const TOKEN = process.env.BROWSER_AGENT_TOKEN ?? "";

const FillSchema = z.object({
  bookingId: z.string().regex(ID),
  door: DoorSchema.optional(),
  booking: BookingSchema.optional(),
  wait: z.boolean().optional(),
});

type Job = { result: FillResult; finished: Promise<FillResult> };
const jobs = new Map<string, Job>();
const store = getServices().store;
let queue: Promise<unknown> = Promise.resolve();
let browser: Promise<Browser> | undefined;
let frame: Buffer | undefined;
let showing = "";

function getBrowser(): Promise<Browser> {
  browser ??= chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH }).then(
    (b) => {
      b.on("disconnected", () => (browser = undefined));
      return b;
    },
    (err) => {
      browser = undefined;
      throw err;
    },
  );
  return browser;
}

const resultFile = (id: string) => path.join(OUT, id, "result.json");

async function savedResult(id: string): Promise<FillResult | null> {
  try {
    return FillResultSchema.parse(JSON.parse(await readFile(resultFile(id), "utf8")));
  } catch {
    return null;
  }
}

async function run(door: Door, booking: Booking, base: string): Promise<FillResult> {
  const started = performance.now();
  showing = `${door.name}: ${booking.request.what}`;
  const outDir = path.join(OUT, booking.id);
  let result: FillResult;
  try {
    const o = await fillForm({
      browser: await getBrowser(),
      url: FORM_URL,
      allowedHost: ALLOWED_HOST,
      values: formValues(booking),
      outDir,
      onFrame: (jpeg) => (frame = jpeg),
      beforeSubmit: () => writeFile(resultFile(booking.id), JSON.stringify({ bookingId: booking.id, status: "running", submitted: true })),
    });
    const link = (name: string, has?: string) => (has ? `${base}/files/${booking.id}/${name}` : undefined);
    result = {
      bookingId: booking.id,
      status: o.status,
      submitted: o.submitted,
      reason: o.reason,
      finalUrl: o.finalUrl,
      receivedText: o.receivedText,
      planner: o.planner,
      files: { before: link("before.png", o.files.before), after: link("after.png", o.files.after), video: link("video.webm", o.files.video) },
    };
  } catch (err) {
    result = { bookingId: booking.id, status: "error", submitted: false, reason: (err as Error).message.split("\n")[0] };
  }
  result.ms = Math.round(performance.now() - started);
  await writeFile(resultFile(booking.id), JSON.stringify(result, null, 2)).catch((err) =>
    console.log(`[browser] result for ${booking.id} not saved: ${(err as Error).message}`),
  );
  const ok = result.status === "done";
  console.log(`[browser] fill ${booking.id} ${FORM_URL} ${result.ms}ms ${ok ? "ok" : `error ${result.status}: ${result.reason}`}`);
  const text = ok ? `a browser filled ${door.name}'s web form with the request` : `web form not filled (${result.reason}), the confirm page is used`;
  // Not awaited: the caller should not wait for the log. Proof bookings are not in the store and stay out of it.
  void store
    .getBooking(booking.id)
    .then((b) => b && store.log({ kind: ok ? "owner" : "error", doorId: door.id, bookingId: booking.id, text }))
    .catch(() => {});
  return result;
}

type Started = Job | { error: string; status: number };
const starting = new Map<string, Promise<Started>>();

// One start per booking at a time, so two requests for the same booking can never both queue a fill.
function start(input: z.infer<typeof FillSchema>, base: string): Promise<Started> {
  const id = input.bookingId;
  let s = starting.get(id);
  if (!s) {
    s = startOne(input, base).finally(() => starting.delete(id));
    starting.set(id, s);
  }
  return s;
}

async function startOne(input: z.infer<typeof FillSchema>, base: string): Promise<Started> {
  const id = input.bookingId;
  const known = jobs.get(id);
  if (known && (known.result.status === "running" || known.result.submitted)) return known;
  if (!known) {
    const saved = await savedResult(id);
    if (saved?.submitted) {
      // "running" on disk means the service stopped during the submit: it may have gone out, so never again.
      const result: FillResult =
        saved.status === "running" ? { ...saved, status: "error", reason: "the service restarted during the submit" } : saved;
      const job = { result, finished: Promise.resolve(result) };
      jobs.set(id, job);
      return job;
    }
  }
  const booking = input.booking ?? (await store.getBooking(id));
  if (!booking || booking.id !== id) return { error: "no such booking", status: 404 };
  const door = input.door ?? (await store.getDoor(booking.doorId));
  if (!door || door.id !== booking.doorId) return { error: "no such door", status: 404 };
  if (door.bookingMethod !== "form") return { error: "this business does not take requests by web form", status: 409 };

  const job: Job = { result: { bookingId: id, status: "running", submitted: false }, finished: Promise.resolve(null as never) };
  const next = () => run(door, booking, base);
  const mine = queue.then(next, next);
  queue = mine.catch(() => {});
  job.finished = mine.then(
    (r) => (job.result = r),
    (err) => (job.result = { bookingId: id, status: "error", submitted: false, reason: (err as Error).message.split("\n")[0] }),
  );
  jobs.set(id, job);
  return job;
}

function publicUrl(req: IncomingMessage): string {
  if (process.env.BROWSER_PUBLIC_URL) return process.env.BROWSER_PUBLIC_URL.replace(/\/+$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string) ?? "http";
  return `${proto}://${req.headers.host}`;
}

async function body(req: IncomingMessage): Promise<string> {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 200_000) throw new Error("body too large");
  }
  return data;
}

function send(res: ServerResponse, status: number, type: string, payload: string | Buffer) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" });
  res.end(payload);
}
const json = (res: ServerResponse, status: number, data: unknown) => send(res, status, "application/json", JSON.stringify(data));

const BLANK = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#111"/>' +
    '<text x="640" y="370" fill="#888" font-family="sans-serif" font-size="28" text-anchor="middle">Waiting for a request</text></svg>',
);

const LIVE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Findland: the browser at work</title>
<style>body{margin:0;background:#0b0b0c;color:#eee;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center}
h1{font-size:18px;font-weight:600;margin:16px 0 4px}p{margin:0 0 12px;color:#9a9a9a;font-size:14px}
img{width:min(96vw,1280px);aspect-ratio:16/9;border:1px solid #333;border-radius:8px;background:#111}</style></head>
<body><h1>A browser fills the business's own web form</h1><p id="s">Waiting for a request</p><img id="v" alt="The browser at work" src="/live.jpg">
<script>
const v=document.getElementById("v"),s=document.getElementById("s");
setInterval(()=>{const i=new Image();i.onload=()=>{v.src=i.src};i.src="/live.jpg?t="+Date.now()},400);
setInterval(async()=>{try{const j=await(await fetch("/state")).json();s.textContent=j.text}catch{}},1000);
</script></body></html>`;

function state() {
  const all = [...jobs.values()].map((j) => j.result);
  const running = all.find((r) => r.status === "running");
  const last = all.at(-1);
  const text = running
    ? `Filling the form. ${showing}`
    : last
      ? last.status === "done"
        ? `Sent in ${((last.ms ?? 0) / 1000).toFixed(1)} s. ${showing}`
        : `Stopped (${last.reason}). The owner gets the confirm page instead.`
      : "Waiting for a request";
  return { text, running: Boolean(running), last: last && { status: last.status, ms: last.ms, reason: last.reason } };
}

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://local");
  const parts = url.pathname.split("/").filter(Boolean);

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/live")) return send(res, 200, "text/html", LIVE_PAGE);
  if (req.method === "GET" && url.pathname === "/live.jpg") {
    return frame ? send(res, 200, "image/jpeg", frame) : send(res, 200, "image/svg+xml", BLANK);
  }
  if (req.method === "GET" && url.pathname === "/state") return json(res, 200, state());
  if (req.method === "GET" && url.pathname === "/health") {
    return json(res, 200, { ok: true, store: storeStatus().kind, planner: plannerMode(), form: FORM_URL, allowedHost: ALLOWED_HOST, token: Boolean(TOKEN), jobs: jobs.size });
  }

  if (req.method === "POST" && url.pathname === "/fill") {
    if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { error: "not allowed" });
    let raw: unknown;
    try {
      raw = JSON.parse(await body(req));
    } catch {
      return json(res, 400, { error: "the body is not JSON" });
    }
    const parsed = FillSchema.safeParse(raw);
    if (!parsed.success) return json(res, 400, { error: parsed.error.message });
    const job = await start(parsed.data, publicUrl(req));
    if ("error" in job) return json(res, job.status, { error: job.error });
    if (parsed.data.wait) return json(res, 200, await job.finished);
    return json(res, job.result.status === "running" ? 202 : 200, job.result);
  }

  if (req.method === "GET" && parts[0] === "jobs" && parts.length === 2) {
    const result = jobs.get(parts[1])?.result ?? (ID.test(parts[1]) ? await savedResult(parts[1]) : null);
    return result ? json(res, 200, result) : json(res, 404, { error: "no such job" });
  }

  if (req.method === "GET" && parts[0] === "files" && parts.length === 3 && ID.test(parts[1]) && FILES[parts[2]]) {
    const file = path.join(OUT, parts[1], parts[2]);
    const info = await stat(file).catch(() => null);
    if (!info) return json(res, 404, { error: "no such file" });
    res.writeHead(200, { "Content-Type": FILES[parts[2]], "Content-Length": info.size, "Access-Control-Allow-Origin": "*" });
    return void createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  }
  return json(res, 404, { error: "not found" });
}

createServer((req, res) => {
  route(req, res).catch((err) => {
    console.log(`[browser] ${req.method} ${req.url} error ${(err as Error).message}`);
    if (!res.headersSent) json(res, 500, { error: "browser service error" });
  });
}).listen(PORT, () => {
  console.log(`form filler on http://localhost:${PORT} form=${FORM_URL} allowed=${ALLOWED_HOST} planner=${plannerMode()} store=${storeStatus().kind}`);
  getBrowser()
    .then((b) => warmPlan(b, FORM_URL, ALLOWED_HOST))
    .then((r) => console.log(`[browser] form read at start: ${r}`))
    .catch((err) => console.log(`[browser] chromium did not start: ${(err as Error).message}`));
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void (browser ?? Promise.resolve(null)).then((b) => b?.close()).finally(() => process.exit(0));
  });
}
