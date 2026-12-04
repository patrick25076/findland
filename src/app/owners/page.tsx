import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { Door } from "@/contracts/door";
import { readTown, townSlug } from "@/app/live/town-file";
import { getServices } from "@/services";
import { FOOTER, nav } from "@/edition-site/shell";
import { FEE_TEXT } from "@/pricing/fee";
import { mergedDoors } from "@/landing/town-count";
import { reachOf } from "@/town/funnel";
import { isDemoDoorId } from "@/claim/guard";

export const metadata: Metadata = {
  title: "For owners: find your business on FindLand",
  description:
    "Search the businesses AI assistants can find in Rovaniemi. Claim yours to take bookings, or remove it.",
  icons: { icon: "/edition/assets/favicon-f.svg", apple: "/edition/assets/touch-icon-wordmark.png" },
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
      <script src="/edition/doors.js" async />
      <script src="/edition/connect.js" async />
      <script src="/edition/bg.js" async />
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

// The doors in the store, or null when it does not answer. Timed here, outside render.
async function listDoors(): Promise<Door[] | null> {
  const started = Date.now();
  try {
    return await getServices().store.listDoors();
  } catch (e) {
    console.log(
      `owners store listDoors ${Date.now() - started}ms error ${(e as Error).message}`,
    );
    return null;
  }
}

async function Search({ searchParams }: { searchParams: Query }) {
  await connection();
  const params = await searchParams;
  const q = String([params.q].flat()[0] ?? "")
    .trim()
    .slice(0, 80);
  const removing = params.remove !== undefined;

  const doors = await listDoors();
  const town = await readTown(townSlug(null));
  const kinds = new Map(
    town.doors.map((d) => [d.id, (d as { kind?: string }).kind ?? ""]),
  );

  const merged = await mergedDoors().catch(() => null);
  const inTownFiles = new Set((merged?.doors ?? []).map((d) => d.id));
  const needle = q.toLowerCase();
  const rows = (doors ?? [])
    .filter((d) => !merged || inTownFiles.has(d.id))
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

  // Every business for the coverflow (public/edition/doors.js); the list below stays for readers without JavaScript.
  const everyone = (merged?.doors ?? doors ?? [])
    .map((d) => ({ d, host: hostOf(d.website) }))
    .filter(
      ({ d, host }) =>
        !host.endsWith(".example") && Boolean(d.name) && d.name.length <= 80,
    )
    .sort(
      (a, b) =>
        Number(b.d.status === "claimed") - Number(a.d.status === "claimed") ||
        Number((b.d.offers?.length ?? 0) > 0) -
          Number((a.d.offers?.length ?? 0) > 0) ||
        a.d.name.localeCompare(b.d.name),
    )
    .map(({ d, host }) => ({
      id: d.id,
      name: d.name,
      kind: (kinds.get(d.id) ?? (d as { kind?: string }).kind ?? "").slice(
        0,
        40,
      ),
      host,
      status: d.status ?? "unclaimed",
      reach: reachOf(d) ?? "",
      offer: String(d.offers?.[0]?.name ?? "").slice(0, 70),
      price: String(d.offers?.[0]?.price ?? "").slice(0, 24),
    }));
  const claimedCount = everyone.filter((r) => r.status === "claimed").length;
  const payload = JSON.stringify({ removing, doors: everyone }).replace(
    /</g,
    "\\u003c",
  );
  // Plain HTML that React hands over once: public/edition/doors.js owns it after that.
  const doorsHtml = `<section id="doors" class="doors" aria-label="Businesses on FindLand" hidden>
    <div class="wrap"><div class="door-filters" role="group" aria-label="Show">
      <button type="button" data-f="all" aria-pressed="true">All <span>${everyone.length}</span></button>
      <button type="button" data-f="claimed" aria-pressed="false">Claimed <span>${claimedCount}</span></button>
      <button type="button" data-f="found" aria-pressed="false">Not claimed yet <span>${everyone.length - claimedCount}</span></button>
    </div></div>
    <div class="door-stage" tabindex="0" aria-label="Businesses. Use the arrow keys to move between them"></div>
    <div class="door-nav"><button type="button" class="door-prev" aria-label="Previous business">‹</button><span class="door-count"></span><button type="button" class="door-next" aria-label="Next business">›</button></div>
    <p class="door-status" aria-live="polite"></p>
    <script id="doors-data" type="application/json">${payload}</script>
  </section>`;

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
      <div dangerouslySetInnerHTML={{ __html: doorsHtml }} />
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
                          <span className="chip on">Claimed</span>
                        )}
                        {isDemoDoorId(door.id) && <Link
                          href={`/claim/${door.id}`}
                          className={
                            door.status === "unclaimed"
                              ? "button bright small"
                              : "button ghost small"
                          }
                        >
                          {door.status === "unclaimed" ? "Claim" : "Owner page"}
                        </Link>}
                        <a
                          href={`/owners/listing?doorId=${encodeURIComponent(door.id)}`}
                          className="button ghost small"
                        >
                          Confirm listing
                        </a>
                        {isDemoDoorId(door.id) && <Link
                          href={`/owners/remove/${door.id}`}
                          className="button ghost small"
                        >
                          Remove
                        </Link>}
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
