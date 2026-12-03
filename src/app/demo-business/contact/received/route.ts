import { z } from "zod";

const ReceivedSchema = z.object({
  fullName: z.string().max(200),
  email: z.string().max(200),
  phone: z.string().max(60),
  service: z.string().max(500),
  visitDate: z.string().max(20),
  visitTime: z.string().max(10),
  people: z.string().max(6),
  details: z.string().max(4000),
});
type Field = keyof z.infer<typeof ReceivedSchema>;

const LABELS: Record<Field, string> = {
  fullName: "Name",
  email: "Email",
  phone: "Phone",
  service: "Needs",
  visitDate: "Day",
  visitTime: "Time",
  people: "People",
  details: "Message",
};
const FIELDS = Object.keys(LABELS) as Field[];

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

// The receiving page of the demo contact form. It keeps nothing: it shows back what the form sent.
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return new Response("This page takes the contact form only.", { status: 400 });
  const parsed = ReceivedSchema.safeParse(Object.fromEntries(FIELDS.map((k) => [k, String(form.get(k) ?? "")])));
  if (!parsed.success) return new Response("The form was not filled in correctly.", { status: 400 });

  const rows = FIELDS.filter((k) => parsed.data[k])
    .map(
      (k) =>
        `<tr><th style="text-align:left;vertical-align:top;padding:6px 16px 6px 0;white-space:nowrap">${LABELS[k]}</th>` +
        `<td data-field="${k}" style="padding:6px 0">${esc(parsed.data[k])}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Request received, Koski Plumbing</title></head>
<body style="margin:0"><main style="max-width:640px;margin:0 auto;padding:32px 24px;font-family:Georgia,serif;line-height:1.5">
<h1 style="margin:0">Koski Plumbing</h1>
<h2 style="color:#1a7f37">Request received</h2>
<p>This is what reached the business:</p>
<table style="border-collapse:collapse">${rows}</table>
<p style="margin-top:28px;font-size:13px;color:#666">A demo business form run by the Findland team.</p>
</main></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export function GET(req: Request) {
  return Response.redirect(new URL("/demo-business/contact", req.url), 303);
}
