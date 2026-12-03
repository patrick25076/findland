import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { CopyAddress } from "@/landing/copy-address";
import { CountLine, CountLineWaiting, TownDots, TownDotsWaiting } from "@/landing/town-now";
import "@/landing/landing.css";

const grotesk = Schibsted_Grotesk({ variable: "--fl-font", subsets: ["latin"] });

const LINE = "Any AI assistant can book a local business in Finland that only takes bookings by phone or email.";
const CONNECTOR = "https://mcp.findland.app/mcp";

export const metadata: Metadata = {
  title: "Findland: AI assistants can book local businesses in Finland",
  description: `${LINE} The owner confirms each booking on their phone and pays a fixed fee only for bookings they confirm.`,
  openGraph: {
    title: "Findland",
    description: LINE,
    url: "https://findland.app",
    siteName: "Findland",
    type: "website",
  },
};

export default function Home() {
  return (
    <div className={`fl ${grotesk.variable}`}>
      <main className="fl-wrap">
        <section className="fl-hero">
          <div>
            <h1 className="fl-name">Findland</h1>
            <p className="fl-line">{LINE}</p>
            <Suspense fallback={<CountLineWaiting />}>
              <CountLine />
            </Suspense>
            <div className="fl-actions">
              <Link href="/live" className="fl-btn">
                Watch the live map
              </Link>
              <Link href="/chat" className="fl-btn fl-btn-quiet">
                Book by chat
              </Link>
            </div>
          </div>
          <Suspense fallback={<TownDotsWaiting />}>
            <TownDots />
          </Suspense>
        </section>

        <ol className="fl-steps">
          <li>
            <h2>Found from its own website</h2>
            <p>
              Keenable reads the pages the business already has. Services, hours and phone number each keep a link
              to the page they came from.
            </p>
          </li>
          <li>
            <h2>The owner confirms on their phone</h2>
            <p>
              An assistant sends a booking request. The owner answers yes, no or another time, and the assistant
              tells the guest.
            </p>
          </li>
          <li>
            <h2>A fixed fee per confirmed booking</h2>
            <p>
              The business pays through CREEM, only for bookings it confirms. Questions and declined requests cost
              nothing.
            </p>
          </li>
        </ol>

        <section className="fl-two">
          <div className="fl-panel">
            <h2>Add Findland to your assistant</h2>
            <CopyAddress address={CONNECTOR} />
            <ol className="fl-how">
              <li>In Claude, open Settings, then Connectors, and choose &quot;Add custom connector&quot;.</li>
              <li>Paste the address, then ask Claude to find a plumber in Rovaniemi for tomorrow at 9:00.</li>
            </ol>
          </div>
          <div className="fl-panel">
            <h2>Is this your business?</h2>
            <p>
              Being found is free. Claim your business and assistants can send you booking requests. You confirm
              each one yourself.
            </p>
            <Link href="/owners" className="fl-btn">
              Claim it
            </Link>
            <Link href="/owners?remove=1" className="fl-link">
              Remove my listing
            </Link>
          </div>
        </section>

        <footer className="fl-foot">
          <p>
            Business pages are found and read by <a href="https://keenable.ai">Keenable</a>. Payments run through{" "}
            <a href="https://www.creem.io">CREEM</a> and are in test mode: no real money moves.
          </p>
          <p>
            Data: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, the Finnish
            company register (<a href="https://www.prh.fi/en/">PRH</a>),{" "}
            <a href="https://www.digitraffic.fi/en/">Digitraffic</a> and the{" "}
            <a href="https://en.ilmatieteenlaitos.fi/open-data">Finnish Meteorological Institute</a>.
          </p>
        </footer>
      </main>
    </div>
  );
}
