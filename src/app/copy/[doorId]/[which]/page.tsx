import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SteadySchema } from "@/contracts/steady";
import { phoneDigits } from "@/keenable/time-machine/steady";
import copies from "../../../../../data/time-machine/rovaniemi-copies.json";
import steady from "../../../../../data/time-machine/rovaniemi-steady.json";

// One kept copy of a business's home page, as stored when the two copies were compared (task tm2).
// The page text is shown as plain text, never as HTML.

export const metadata: Metadata = { title: "Kept copy of a home page", robots: { index: false } };

export function generateStaticParams() {
  return Object.keys(copies).flatMap((doorId) => [
    { doorId, which: "oldest" },
    { doorId, which: "newest" },
  ]);
}

type Kept ={ url: string; oldest: { acquiredAt: string; text: string }; newest: { acquiredAt: string; text: string } };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matcher(phone: string | undefined, offers: string[]): RegExp | null {
  const parts = offers.map((o) => o.trim().split(/\s+/).map(escape).join("\\s+"));
  const digits = phoneDigits(phone);
  if (digits) parts.push(digits.split("").join("\\D{0,3}"));
  return parts.length ? new RegExp(`(${parts.join("|")})`, "gi") : null;
}

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

export default async function CopyPage({ params }: { params: Promise<{ doorId: string; which: string }> }) {
  const { doorId, which } = await params;
  const kept = (copies as Record<string, Kept>)[doorId];
  const parsed = SteadySchema.safeParse((steady as Record<string, unknown>)[doorId]);
  if (!kept || !parsed.success || (which !== "oldest" && which !== "newest")) notFound();
  const s = parsed.data;
  const copy = kept[which];
  const other = which === "oldest" ? "newest" : "oldest";
  const re = matcher(s.phone, s.offers);
  const pieces = re ? copy.text.split(re) : [copy.text];

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6 text-zinc-900">
      <p className="text-sm text-zinc-500">Findland, kept copy of a home page</p>
      <h1 className="text-2xl font-bold">
        {kept.url.replace(/^https?:\/\//, "")} as it was on {day(copy.acquiredAt)}
      </h1>
      <p>
        This is the text of{" "}
        <a href={kept.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">
          {kept.url}
        </a>{" "}
        kept by Keenable Time Machine on {day(copy.acquiredAt)}. It is the {which} of {s.copiesKept} kept copies.
      </p>
      <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900" data-steady="line">
        {s.line} What we matched is marked below.{" "}
        <a href={`/copy/${doorId}/${other}`} className="underline">
          See the {other} copy, kept {day(kept[other].acquiredAt)}
        </a>
      </p>
      <pre className="whitespace-pre-wrap break-words rounded-lg bg-zinc-50 p-4 text-sm ring-1 ring-zinc-200">
        {pieces.map((p, i) =>
          i % 2 === 1 ? (
            <mark key={i} className="bg-yellow-200">
              {p}
            </mark>
          ) : (
            p
          ),
        )}
      </pre>
    </main>
  );
}
