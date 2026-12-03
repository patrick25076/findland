import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { removeListing } from "@/doors/card/actions";
import { getServices } from "@/services";
import "@/landing/landing.css";

const grotesk = Schibsted_Grotesk({ variable: "--fl-font", subsets: ["latin"] });

export const metadata: Metadata = { title: "Remove my listing from Findland" };

export default function RemovePage({ params }: PageProps<"/owners/remove/[doorId]">) {
  return (
    <div className={`fl ${grotesk.variable}`}>
      <main className="fl-wrap fl-narrow">
        <Link href="/" className="fl-back">
          Findland
        </Link>
        <Suspense fallback={<p className="fl-note">Loading…</p>}>
          <Remove params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Remove({ params }: { params: Promise<{ doorId: string }> }) {
  await connection();
  const { doorId } = await params;
  const door = await getServices().store.getDoor(doorId);
  if (!door) notFound();

  if (door.status === "off") {
    return (
      <>
        <h1 className="fl-title">{door.name} is removed</h1>
        <p>Assistants can no longer send requests to this business through Findland.</p>
        <Link href="/owners" className="fl-link">
          Back to the list
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="fl-title">Remove {door.name}?</h1>
      <p>
        Only do this if {door.name} is your business. Assistants will no longer be able to send it requests through
        Findland.
      </p>
      <form action={removeListing}>
        <input type="hidden" name="doorId" value={door.id} />
        <button className="fl-btn">Remove this listing</button>
      </form>
      <Link href="/owners" className="fl-link">
        Keep it and go back
      </Link>
    </>
  );
}
