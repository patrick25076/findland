import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { Door } from "@/contracts/door";
import { readTown, townSlug } from "@/app/live/town-file";
import { FEE_TEXT } from "@/pricing/fee";
import { getServices } from "@/services";
import "@/landing/landing.css";

const grotesk = Schibsted_Grotesk({ variable: "--fl-font", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Find your business on Findland",
  description: "Search the businesses AI assistants can find in Rovaniemi. Claim yours to take bookings, or remove it.",
};

const MAX_ROWS = 60;

type Query = Promise<{ q?: string | string[]; remove?: string | string[] }>;

export default function OwnersPage({ searchParams }: { searchParams: Query }) {
  return (
    <div className={`fl ${grotesk.variable}`}>
      <main className="fl-wrap fl-narrow">
        <Link href="/" className="fl-back">
          Findland
        </Link>
        <Suspense fallback={<p className="fl-note">Loading the businesses…</p>}>
          <Search searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

function hostOf(url?: string) {
  if (!url) return "";
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function Search({ searchParams }: { searchParams: Query }) {
  await connection();
  const params = await searchParams;
  const q = String([params.q].flat()[0] ?? "").trim().slice(0, 80);
  const removing = params.remove !== undefined;

  const started = Date.now();
  let doors: Door[] | null = null;
  try {
    doors = await getServices().store.listDoors();
  } catch (e) {
    console.log(`owners store listDoors ${Date.now() - started}ms error ${(e as Error).message}`);
  }
  const town = await readTown(townSlug(null));
  const kinds = new Map(town.doors.map((d) => [d.id, (d as { kind?: string }).kind ?? ""]));

  const needle = q.toLowerCase();
  const rows = (doors ?? [])
    .map((d) => ({ door: d, kind: kinds.get(d.id) ?? "", host: hostOf(d.website) }))
    .filter((r) => !needle || `${r.door.name} ${r.kind} ${r.host}`.toLowerCase().includes(needle))
    .sort((a, b) => a.door.name.localeCompare(b.door.name));
  const shown = rows.slice(0, MAX_ROWS);

  return (
    <>
      <h1 className="fl-title">{removing ? "Remove my listing" : "Is this your business? Claim it"}</h1>
      <p>
        {removing
          ? "Find your business, then choose Remove. Assistants can no longer send it requests."
          : `Find your business, then choose Claim. Being found is free. ${FEE_TEXT}`}
      </p>
      <form className="fl-search" action="/owners">
        {removing && <input type="hidden" name="remove" value="1" />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Business name or website"
          aria-label="Business name or website"
          autoFocus
        />
        <button className="fl-btn">Search</button>
      </form>

      {doors === null ? (
        <p className="fl-note">The list could not be loaded. Reload the page to try again.</p>
      ) : shown.length === 0 ? (
        <p className="fl-note">
          No business matches &quot;{q}&quot;. Try a shorter part of the name, or the website address.
        </p>
      ) : (
        <>
          <p className="fl-note">
            {rows.length} {rows.length === 1 ? "business" : "businesses"}
            {q ? ` for "${q}"` : " that assistants can find today"}
            {rows.length > shown.length ? `. Showing the first ${shown.length}: type more of the name` : ""}.
          </p>
          <ul className="fl-results">
            {shown.map(({ door, kind, host }) => (
              <li key={door.id}>
                <div>
                  <strong>{door.name}</strong>
                  <small>{[kind, host, door.town].filter(Boolean).join(", ")}</small>
                </div>
                {door.status === "off" ? (
                  <span className="fl-note">Listing removed</span>
                ) : (
                  <div className="fl-row-actions">
                    <Link href={`/claim/${door.id}`} className="fl-link">
                      {door.status === "unclaimed" ? "Claim" : "Owner page"}
                    </Link>
                    <Link href={`/owners/remove/${door.id}`} className="fl-link">
                      Remove
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
