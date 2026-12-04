import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Booking } from "@/contracts/booking";
import { FREE_BOOKINGS, freeBookingsLeft } from "@/outreach/free-bookings";
import { payBlockFor } from "@/payment/pay-block";
import { PayBlockView } from "@/payment/pay-block-view";
import { AutoRefresh } from "../../auto-refresh";
import { formatWhen, services } from "../../services";
import { confirmBooking, declineBooking, offerOtherTime } from "./actions";
import { requireStagePage } from "@/safety/stage-gate";

const bigButton = "w-full rounded-xl px-4 py-5 text-2xl font-semibold";

export default function RequestPage({ params }: PageProps<"/r/[bookingId]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
      <Request params={params} />
    </Suspense>
  );
}

function helsinkiInput(iso: string) {
  const d = new Date(new Date(iso).getTime() + 3600_000 + 2 * 3600_000);
  return d.toISOString().slice(0, 16);
}

async function Request({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const { store, flow } = await services();
  await requireStagePage(`/r/${encodeURIComponent(bookingId)}`);
  const booking = await flow.get(bookingId).catch(() => notFound());
  const door = await store.getDoor(booking.doorId);
  const others = (await store.listBookings(booking.doorId)).filter(
    (b) => b.id !== booking.id && (b.status === "sent_to_owner" || b.status === "requested"),
  );
  const r = booking.request;
  const open = booking.status === "sent_to_owner" || booking.status === "requested";
  const pay = payBlockFor(door, booking);

  return (
    <>
      <AutoRefresh />
      <header>
        <p className="text-sm text-zinc-500">New booking request</p>
        {booking.demoMode && (
          <p className="font-semibold text-amber-700">
            Demo mode: this page is answered by the Findland team. Nothing was sent to {door?.name ?? "the business"}.
          </p>
        )}
        <h1 className="text-3xl font-bold">{door?.name ?? "Your business"}</h1>
      </header>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="text-2xl font-semibold">{r.what}</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-zinc-500">When</dt>
          <dd className="font-semibold">{formatWhen(r.when)}</dd>
          <dt className="text-zinc-500">People</dt>
          <dd className="font-semibold">{r.partySize}</dd>
          <dt className="text-zinc-500">Name</dt>
          <dd className="font-semibold">{r.guestName}</dd>
        </dl>
        <p className="mt-3 text-sm text-zinc-500">Sent by an AI assistant for its user. The guest pays you as usual.</p>
      </section>

      {open ? (
        <div className="flex flex-col gap-3">
          <form action={confirmBooking}>
            <input type="hidden" name="bookingId" value={booking.id} />
            <button className={`${bigButton} bg-emerald-600 text-white`}>Confirm</button>
          </form>
          <form action={declineBooking}>
            <input type="hidden" name="bookingId" value={booking.id} />
            <button className={`${bigButton} bg-red-600 text-white`}>Decline</button>
          </form>
          <form action={offerOtherTime} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
            <input type="hidden" name="bookingId" value={booking.id} />
            <label className="text-base text-zinc-600">
              Another time
              <input
                type="datetime-local"
                name="otherTime"
                required
                defaultValue={helsinkiInput(r.when)}
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-3 text-lg"
              />
            </label>
            <button className={`${bigButton} bg-zinc-900 text-white`}>Offer this time</button>
          </form>
          <p className="text-center text-sm text-zinc-500">
            {door?.status === "unclaimed"
              ? `Free booking: ${freeBookingsLeft(door)} of ${FREE_BOOKINGS} left. One is used only if you confirm and the guest keeps it.`
              : "1 credit is used only if you confirm and the guest keeps it."}
          </p>
        </div>
      ) : (
        <Answered booking={booking} />
      )}

      {pay && <PayBlockView pay={pay} />}

      {others.length > 0 && (
        <section className="rounded-2xl bg-amber-50 p-4">
          <h2 className="font-semibold">{others.length} more waiting</h2>
          <ul>
            {others.map((b) => (
              <li key={b.id}>
                <Link href={`/r/${b.id}`} className="block py-2 underline">
                  {b.request.what}, {b.request.partySize} people, {formatWhen(b.request.when)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {door && (
        <Link href={`/claim/${door.id}`} className="text-center text-base text-zinc-600 underline">
          Your door and wallet
        </Link>
      )}
    </>
  );
}

function Answered({ booking }: { booking: Booking }) {
  const words: Partial<Record<Booking["status"], [string, string]>> = {
    confirmed: ["Confirmed", "bg-emerald-100 text-emerald-900"],
    in_window: ["Confirmed", "bg-emerald-100 text-emerald-900"],
    charged: [booking.paidBy === "free" ? "Confirmed, free booking, no fee" : "Confirmed, 1 credit paid", "bg-emerald-100 text-emerald-900"],
    declined: ["Declined", "bg-red-100 text-red-900"],
    counter_offer: ["You offered another time", "bg-amber-100 text-amber-900"],
    cancelled: ["Cancelled by the guest", "bg-zinc-200 text-zinc-800"],
    refused: [`Refused: ${booking.refusedReason ?? "outside your limits"}`, "bg-red-100 text-red-900"],
  };
  const [text, color] = words[booking.status] ?? [booking.status, "bg-zinc-200"];
  const other = booking.ownerAnswer?.otherTime;
  return (
    <section className={`rounded-2xl p-5 text-center ${color}`}>
      <p className="text-2xl font-bold">{text}</p>
      {other && <p className="mt-1">{formatWhen(other)}</p>}
      <p className="mt-1 text-base">The assistant has been told.</p>
    </section>
  );
}
