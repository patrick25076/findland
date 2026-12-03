import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { Door } from "@/contracts/door";
import { readTown, townSlug } from "@/app/live/town-file";
import { getServices } from "@/services";
import { FOOTER, nav } from "@/edition-site/shell";
import { RING_SECTION } from "@/edition-site/ring";
import { FEE_TEXT } from "@/pricing/fee";

export const metadata: Metadata = {
  title: "For owners: find your business on FindLand",
  description:
    "Search the businesses AI assistants can find in Rovaniemi. Claim yours to take bookings, or remove it.",
  icons: { icon: "/edition/assets/favicon.svg" },
};

const MAX_ROWS = 60;

type Query = Promise<{ q?: string | string[]; remove?: string | string[] }>;

// The owners' search in the FindLand Edition look: same nav, type and colours as the public pages.
export default function OwnersPage({ searchParams }: { searchParams: Query }) {
  return (
    <div className="edition owners-page">
      <link rel="stylesheet" href="/edition/styles.css" precedence="edition" />
      <link rel="stylesheet" href="/edition/edition.css" precedence="edition" />
      <link rel="stylesheet" href="/edition/story.css" precedence="edition" />
      <div className="sky-field" aria-hidden="true">
        <canvas id="pixel-night" />
      </div>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div dangerouslySetInnerHTML={{ __html: nav("/owners") }} />
      <main id="main">
        <Suspense
          fallback={
            <section className="page-head owners-head">
              <div className="wrap">
                <h1>Is this your business?</h1>
                <p className="lede">Loading the businesses…</p>
              </div>
            </section>
          }
        >
          <Search searchParams={searchParams} />
        </Suspense>
      </main>
      <div dangerouslySetInnerHTML={{ __html: FOOTER }} />
      <script src="/edition/main.js" async />
      <script src="/edition/edition-sky.js" async />
      <script src="/edition/ring.js" async />
      <script src="/edition/story.js" async />
      <script src="/edition/snow.js" async />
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
  const q = String([params.q].flat()[0] ?? "")
    .trim()
    .slice(0, 80);
  const removing = params.remove !== undefined;

  const started = Date.now();
  let doors: Door[] | null = null;
  try {
    doors = await getServices().store.listDoors();
  } catch (e) {
    console.log(
      `owners store listDoors ${Date.now() - started}ms error ${(e as Error).message}`,
    );
  }
  const town = await readTown(townSlug(null));
  const kinds = new Map(
    town.doors.map((d) => [d.id, (d as { kind?: string }).kind ?? ""]),
  );

  const needle = q.toLowerCase();
  const rows = (doors ?? [])
    .map((d) => ({
      door: d,
      kind: kinds.get(d.id) ?? "",
      host: hostOf(d.website),
    }))
    .filter((r) => !r.host.endsWith(".example"))
    .filter(
      (r) =>
        !needle ||
        `${r.door.name} ${r.kind} ${r.host}`.toLowerCase().includes(needle),
    )
    .sort((a, b) => a.door.name.localeCompare(b.door.name));
  const shown = rows.slice(0, MAX_ROWS);

  return (
    <>
      <section className="page-head owners-head">
        <div className="wrap">
          <h1>{removing ? "Remove my listing." : "Is this your business?"}</h1>
          <p className="lede">
            {removing
              ? "Find your business, then choose Remove. Assistants can no longer send it requests."
              : `Find it, then claim it. Being found is free. ${FEE_TEXT}`}
          </p>
          <form
            className="find-box owners-search"
            action="/owners"
            role="search"
          >
            {removing && <input type="hidden" name="remove" value="1" />}
            <label className="sr-only" htmlFor="owner-q">
              Business name or website
            </label>
            <input
              id="owner-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Business name or website"
              autoFocus
            />
            <button className="button bright" type="submit">
              Search
            </button>
          </form>
        </div>
      </section>
      <div dangerouslySetInnerHTML={{ __html: RING_SECTION }} />
      <section className="owners-results">
        <div className="wrap">
          {doors === null ? (
            <p className="owners-note">
              The list could not be loaded. Reload the page to try again.
            </p>
          ) : shown.length === 0 ? (
            <p className="owners-note">
              No business matches “{q}”. Try a shorter part of the name, or the
              website address.
            </p>
          ) : (
            <>
              <p className="owners-note">
                {rows.length} {rows.length === 1 ? "business" : "businesses"}
                {q ? ` for “${q}”` : " that assistants can find today"}
                {rows.length > shown.length
                  ? `. Showing the first ${shown.length}: type more of the name`
                  : ""}
                .
              </p>
              <ul className="owners-list">
                {shown.map(({ door, kind, host }) => (
                  <li key={door.id}>
                    <div className="owners-who">
                      <b>{door.name}</b>
                      <small>
                        {[kind, host, door.town].filter(Boolean).join(" · ")}
                      </small>
                    </div>
                    {door.status === "off" ? (
                      <span className="chip">Listing removed</span>
                    ) : (
                      <div className="owners-acts">
                        {door.status === "claimed" && (
                          <span className="chip on">Takes bookings</span>
                        )}
                        <Link
                          href={`/claim/${door.id}`}
                          className={
                            door.status === "unclaimed"
                              ? "button bright small"
                              : "button ghost small"
                          }
                        >
                          {door.status === "unclaimed" ? "Claim" : "Owner page"}
                        </Link>
                        <Link
                          href={`/owners/remove/${door.id}`}
                          className="button ghost small"
                        >
                          Remove
                        </Link>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </>
  );
}
