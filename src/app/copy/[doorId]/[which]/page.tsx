import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SteadySchema } from "@/contracts/steady";
import type { Matches } from "@/keenable/time-machine/steady";
import matches from "../../../../../data/time-machine/rovaniemi-matches.json";
import steady from "../../../../../data/time-machine/rovaniemi-steady.json";

// One kept copy of a business's home page, as compared in task tm2. The page's own text is the business's, so it is
// neither shown nor published: the full copies stay on the team's machine (data/time-machine/private/, not in git)
// and only what was matched in them (the phone number and the services, as short quotes) is read here.

export const metadata: Metadata = { title: "Kept copy of a home page", robots: { index: false } };

export function generateStaticParams() {
  return Object.keys(matches).flatMap((doorId) => [
    { doorId, which: "oldest" },
    { doorId, which: "newest" },
  ]);
}

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

export default async function CopyPage({ params }: { params: Promise<{ doorId: string; which: string }> }) {
  const { doorId, which } = await params;
  const kept = (matches as Matches)[doorId];
  const parsed = SteadySchema.safeParse((steady as Record<string, unknown>)[doorId]);
  if (!kept || !parsed.success || (which !== "oldest" && which !== "newest")) notFound();
  const s = parsed.data;
  const copy = kept[which];
  const other = which === "oldest" ? "newest" : "oldest";
  const found = copy.found;

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6 text-zinc-900">
      <p className="text-sm text-zinc-500">Findland, kept copy of a home page</p>
      <h1 className="text-2xl font-bold">
        {kept.url.replace(/^https?:\/\//, "")} as it was on {day(copy.acquiredAt)}
      </h1>
      <p>
        What we matched in the copy of{" "}
        <a href={kept.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">
          {kept.url}
        </a>{" "}
        kept by Keenable Time Machine on {day(copy.acquiredAt)}. It is the {which} of {s.copiesKept} kept copies. The
        page itself is the business&apos;s own: read it on their site.
      </p>
      <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900" data-steady="line">
        {s.line} What we matched is listed below.{" "}
        <a href={`/copy/${doorId}/${other}`} className="underline">
          See the {other} copy, kept {day(kept[other].acquiredAt)}
        </a>
      </p>
      <ul className="list-disc space-y-1 rounded-lg bg-zinc-50 p-4 pl-8 text-sm ring-1 ring-zinc-200" data-found="list">
        {found.length ? found.map((f) => <li key={f}>&ldquo;{f}&rdquo;</li>) : <li>Nothing we look for was on this copy.</li>}
      </ul>
    </main>
  );
}
