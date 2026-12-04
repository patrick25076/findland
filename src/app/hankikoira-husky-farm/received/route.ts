import { z } from "zod";
import { HUSKY_NAME, HUSKY_PATH } from "@/demo-husky/farm";
import { HUSKY_INBOX_KEY } from "@/demo-husky/inbox";
import { sharedStore } from "@/store/shared";
import { stageAllowedRequest } from "@/safety/stage-key";

const ReceivedSchema = z.object({
  fullName: z.string().min(1).max(200),
  contact: z.string().max(200),
  service: z.string().max(500),
  visitDate: z.string().max(20),
  visitTime: z.string().max(10),
  people: z.string().max(6),
  details: z.string().max(4000),
});
type Field = keyof z.infer<typeof ReceivedSchema>;
const EntrySchema = ReceivedSchema.extend({ at: z.string() });
type Entry = z.infer<typeof EntrySchema>;

const LABELS: Record<Field, string> = {
  fullName: "Name",
  contact: "Phone or email",
  service: "Tour",
  visitDate: "Date",
  visitTime: "Time",
  people: "People",
  details: "Message",
};
const FIELDS = Object.keys(LABELS) as Field[];
const KEEP = 20;
const KEEP_SECONDS = 24 * 3600;

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

async function inbox(): Promise<Entry[]> {
  const raw: unknown = await sharedStore.getCached(HUSKY_INBOX_KEY).catch(() => null);
  if (!raw) return [];
  try {
    const parsed = EntrySchema.array().safeParse(typeof raw === "string" ? JSON.parse(raw) : raw);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

const table = (e: Entry) =>
  `<table>${FIELDS.filter((k) => e[k])
    .map((k) => `<tr><th>${LABELS[k]}</th><td data-field="${k}">${esc(e[k])}</td></tr>`)
    .join("")}</table>`;

function page(title: string, body: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}, ${HUSKY_NAME}</title>
<style>
body{margin:0;background:#05070c;color:#eef2f6;font-family:Geist,Arial,sans-serif;line-height:1.55}
main{max-width:720px;margin:0 auto;padding:48px 24px}
.k{margin:0;color:#3dffa2;font-size:13px;letter-spacing:.22em;text-transform:uppercase}
h1{margin:10px 0 6px;font-size:40px;letter-spacing:-.03em;line-height:1.05}
h2{margin:28px 0 8px;font-size:22px;color:#3dffa2}
h3{margin:0 0 4px;font-size:15px;font-weight:400;color:#abb4bd}
.c{margin-top:16px;padding:20px 24px;border:1px solid rgba(238,242,246,.13);border-radius:18px;background:linear-gradient(160deg,rgba(22,34,60,.58),rgba(8,12,26,.5))}
table{border-collapse:collapse;width:100%}
th{padding:9px 20px 9px 0;color:#abb4bd;font-weight:400;text-align:left;vertical-align:top;white-space:nowrap;border-bottom:1px solid rgba(238,242,246,.1)}
td{padding:9px 0;overflow-wrap:anywhere;border-bottom:1px solid rgba(238,242,246,.1)}
a{color:#a9c1ff}.f{margin-top:40px;color:#abb4bd;font-size:13px}
</style></head><body><main>
<p class="k">Booking requests</p><h1>${HUSKY_NAME}</h1>
${body}
<p class="f">${HUSKY_NAME} is run by the Findland team for demonstrations. It is not a real company.
No payment is taken on this site. <a href="${HUSKY_PATH}">Back to the farm page</a></p>
</main></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

// The receiving page of the farm's booking form. It shows what arrived, and keeps the last 20 requests for a day.
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return new Response("This page takes the booking form only.", { status: 400 });
  const parsed = ReceivedSchema.safeParse(Object.fromEntries(FIELDS.map((k) => [k, String(form.get(k) ?? "").trim()])));
  if (!parsed.success) return new Response("The form was not filled in correctly.", { status: 400 });

  const entry: Entry = { ...parsed.data, at: new Date().toISOString() };
  const kept = [entry, ...(await inbox())].slice(0, KEEP);
  await sharedStore
    .setCached(HUSKY_INBOX_KEY, JSON.stringify(kept), KEEP_SECONDS)
    .catch((e: unknown) => console.log(`[husky] keep request error ${String(e)}`));

  return page(
    "Request received",
    `<h2>Request received</h2><p>This is what reached the farm. We answer every request ourselves, usually within the hour.</p>
<div class="c" data-received="latest">${table(entry)}</div>
<p><a href="${HUSKY_PATH}/received">All requests that arrived</a></p>`,
  );
}

export async function GET(req: Request) {
  // sec1: the list holds names and contacts of everyone who sent the form, so only the team reads it.
  if (!stageAllowedRequest(req)) return Response.redirect(new URL(`/stage?next=${encodeURIComponent(`${HUSKY_PATH}/received`)}`, req.url), 303);
  const all = await inbox();
  const list = all.length
    ? all
        .map(
          (e) =>
            `<div class="c"><h3>Arrived ${esc(new Date(e.at).toLocaleString("en-GB", { timeZone: "Europe/Helsinki", dateStyle: "medium", timeStyle: "short" }))}</h3>${table(e)}</div>`,
        )
        .join("")
    : `<p>No request has arrived yet.</p>`;
  return page("Requests that arrived", `<h2>${all.length} ${all.length === 1 ? "request" : "requests"} arrived</h2>${list}`);
}
