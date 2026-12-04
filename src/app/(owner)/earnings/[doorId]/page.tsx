import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DoorCard } from "@/doors/card/door-card";
import type { PayBlock } from "@/contracts/pay-block";
import { shortSource } from "@/doors/card/door-look";
import { payBlock } from "@/payment/pay-block";
import { PayBlockView } from "@/payment/pay-block-view";
import { creditsFor, FEE_TEXT, feeLine } from "@/pricing/fee";
import { AutoRefresh } from "../../auto-refresh";
import { formatWhen, services } from "../../services";
import { setJobValue } from "../actions";
import { euro, thisWeek, type Receipt } from "../earnings";
import { requireStagePage } from "@/safety/stage-gate";

const card = "rounded-2xl bg-white p-4 shadow-sm";

export default function EarningsPage({ params }: PageProps<"/earnings/[doorId]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
      <Earnings params={params} />
    </Suspense>
  );
}

async function Earnings({ params }: { params: Promise<{ doorId: string }> }) {
  const { doorId } = await params;
  const { store, wallet, flow } = await services();
  await requireStagePage(`/earnings/${encodeURIComponent(doorId)}`);
  const door = await store.getDoor(decodeURIComponent(doorId));
  if (!door) notFound();
  await flow.settleDue();
  const [balance, bookings] = await Promise.all([wallet.balance(door.id), store.listBookings(door.id)]);
  const week = thisWeek(door, bookings);
  const free = balance.credits - balance.held;

  return (
    <>
      <AutoRefresh everyMs={4000} />
      <header>
        <p className="text-sm text-zinc-500">Your Findland earnings</p>
        <h1 className="text-3xl font-bold">{door.name}</h1>
      </header>

      <section className={card}>
        <p className="text-2xl font-bold leading-snug" data-testid="week-line">
          This week: {euro(week.jobValueCents)} in confirmed jobs, {euro(week.feesCents)} in fees.
        </p>
        <p className="mt-1 text-base text-zinc-600">
          {week.jobs.length} confirmed {week.jobs.length === 1 ? "job" : "jobs"} since Monday.
          {week.jobsWithoutValue > 0 &&
            ` ${week.jobsWithoutValue} still ${week.jobsWithoutValue === 1 ? "needs" : "need"} the value you charged.`}
        </p>
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold uppercase text-zinc-500">Wallet</h2>
        <p className="mt-1 text-4xl font-bold">
          {free} <span className="text-xl font-normal">credits</span>
        </p>
        <p className="text-sm text-zinc-500">
          {balance.held > 0 ? `${balance.held} held for jobs still in the cancel window. ` : ""}1 credit = 1 euro.
        </p>
        <p className="mt-2 font-semibold" data-testid="fee-line">
          {feeLine(creditsFor(door))}
        </p>
        <p className="mt-1 text-sm text-zinc-600" data-testid="fee-text">
          {FEE_TEXT}
        </p>
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold uppercase text-zinc-500">Jobs and receipts</h2>
        {week.jobs.length === 0 && <p className="mt-1 text-zinc-500">No confirmed jobs this week yet.</p>}
        <ul className="mt-1 divide-y divide-zinc-100">
          {week.jobs.map((j) => (
            <Job key={j.booking.id} job={j} pay={payBlock(door, j.booking.request)} />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold uppercase text-zinc-500">What assistants see</h2>
        <DoorCard door={door} showRemove={false} />
        <Link href={`/claim/${door.id}`} className="text-base text-zinc-600 underline">
          Settings, wallet top up and requests
        </Link>
      </section>
    </>
  );
}

function Job({ job, pay }: { job: Receipt; pay: PayBlock }) {
  const b = job.booking;
  return (
    <li className="flex flex-col gap-2 py-3" data-testid="receipt">
      <div>
        <Link href={`/r/${b.id}`} className="font-semibold underline-offset-2 hover:underline">
          {b.request.what}
        </Link>
        , {b.request.partySize} {b.request.partySize === 1 ? "person" : "people"}
        <br />
        <span className="text-base text-zinc-600">
          {formatWhen(b.request.when)} · {b.request.guestName}
        </span>
      </div>

      {b.jobValueCents !== undefined ? (
        <p className="text-xl font-semibold">{euro(b.jobValueCents)}</p>
      ) : (
        <form action={setJobValue} className="flex gap-2">
          <input type="hidden" name="bookingId" value={b.id} />
          <label className="flex flex-1 items-center gap-2 rounded-lg border border-zinc-300 px-3">
            <span className="text-zinc-500">€</span>
            <input
              name="euros"
              inputMode="decimal"
              placeholder="What you charged"
              aria-label="Job value in euros"
              className="w-full py-2 outline-none"
            />
          </label>
          <button className="rounded-lg bg-zinc-900 px-4 py-2 font-semibold text-white">Save</button>
        </form>
      )}

      <p className="rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs leading-relaxed text-zinc-600">
        Fee {euro(job.feeCents)} {job.feeState === "paid" ? "paid" : `held until ${b.windowEndsAt ? formatWhen(b.windowEndsAt) : "confirmed"}`}
        {b.chargeId && ` · charge ${b.chargeId}`}
        <br />
        Booking {b.id}
        {job.source && (
          <>
            <br />
            Facts from{" "}
            <a href={job.source.sourceUrl} target="_blank" rel="noreferrer" className="underline">
              {shortSource(job.source.sourceUrl)}
            </a>
            , page version read {formatWhen(job.source.readAt)}
          </>
        )}
      </p>
      <PayBlockView pay={pay} compact />
    </li>
  );
}
