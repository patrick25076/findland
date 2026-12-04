import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { BookingStatus } from "@/contracts/booking";
import type { Door, Weekday } from "@/contracts/door";
import { AutoRefresh } from "../../auto-refresh";
import { formatWhen, services } from "../../services";
import { CODE_MINUTES, isDemoDoorId } from "@/claim/guard";
import { FEE_TEXT, feeLine, FREE_BOOKINGS, LEVELS, lowerLevel, PACK_SIZES, shownFee } from "@/pricing/fee";
import { TestModeLabel } from "@/pay/test-label";
import { askLowerLevel, claimDoor, saveSettings, sendTestRequest, setDoorOn, topUp } from "./actions";
import { PaymentField } from "./payment-field";
import { engineView } from "@/engines/engines";

const DAYS: [Weekday, string][] = [
  ["mon", "Mon"],
  ["tue", "Tue"],
  ["wed", "Wed"],
  ["thu", "Thu"],
  ["fri", "Fri"],
  ["sat", "Sat"],
  ["sun", "Sun"],
];

const STATUS_WORDS: Record<BookingStatus, string> = {
  requested: "New",
  sent_to_owner: "Waiting for you",
  confirmed: "Confirmed",
  declined: "Declined",
  counter_offer: "You offered another time",
  in_window: "Confirmed, can still be cancelled",
  charged: "Done, fee paid",
  cancelled: "Cancelled",
  refused: "Refused",
};

const card = "rounded-2xl bg-white p-4 shadow-sm";
const bigButton = "w-full rounded-xl px-4 py-4 text-xl font-semibold";

export default function ClaimPage({ params, searchParams }: PageProps<"/claim/[doorId]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
      <Claim params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Claim({
  params,
  searchParams,
}: {
  params: Promise<{ doorId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { doorId } = await params;
  const refused = (await searchParams).refused === "1";
  const { store, wallet, flow } = await services();
  const door = await store.getDoor(doorId);
  if (!door) notFound();
  await flow.settleDue();
  const unclaimed = door.status === "unclaimed";
  // An unclaimed door has no wallet: asking for its balance would open one in CREEM.
  const [balance, bookings] = await Promise.all([
    unclaimed ? { doorId: door.id, credits: 0, held: 0 } : wallet.balance(door.id),
    store.listBookings(door.id),
  ]);
  const free = balance.credits - balance.held;
  const fee = shownFee(door);
  const books = engineView(door.id);
  const lower = door.status === "unclaimed" ? null : lowerLevel(fee.level);
  const isOn = door.status === "claimed";
  const recent = bookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  return (
    <>
      <AutoRefresh everyMs={4000} />
      <header>
        <p className="text-sm text-zinc-500">Your Findland door</p>
        <h1 className="text-3xl font-bold">{door.name}</h1>
        <p className="text-zinc-600">{door.town}</p>
        {books.bookingEngine && (
          <p className="text-sm text-zinc-600" data-testid="books-through">
            Books through {books.bookingEngine}
            {books.bookUrl && (
              <>
                {": "}
                <a href={books.bookUrl} target="_blank" rel="noreferrer" className="break-all underline">
                  {books.bookUrl.replace(/^(https?:\/\/|mailto:|tel:)/, "").slice(0, 70)}
                </a>
              </>
            )}
            {books.bookingEngineDetail && (
              <span className="text-zinc-400"> (read from their site on {books.bookingEngineDetail.readAt.slice(0, 10)})</span>
            )}
          </p>
        )}
      </header>

      {door.status === "unclaimed" ? (
        <form action={claimDoor} className={card}>
          <input type="hidden" name="doorId" value={door.id} />
          <p className="mb-3">
            AI assistants can already see this card. Claim it so they can send you bookings.
          </p>
          {!isDemoDoorId(door.id) && (
            <label className="mb-3 block" data-testid="claim-code">
              We send a 6 digit code to the phone or email on your own site. It works for {CODE_MINUTES} minutes.
              Only the owner can claim this business.
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                placeholder="Code"
                className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-3 text-2xl tracking-widest"
              />
            </label>
          )}
          {refused && (
            <p className="mb-3 font-semibold text-red-700" data-testid="claim-refused">
              Not claimed. That code is not right, or no code is open for this business.
            </p>
          )}
          <button className={`${bigButton} bg-emerald-600 text-white`}>This is my business</button>
        </form>
      ) : (
        <form action={setDoorOn} className={`${card} flex items-center justify-between gap-4`}>
          <input type="hidden" name="doorId" value={door.id} />
          <input type="hidden" name="on" value={isOn ? "0" : "1"} />
          <div>
            <p className="font-semibold">{isOn ? "Taking bookings" : "Not taking bookings"}</p>
            <p className="text-sm text-zinc-500">
              {isOn ? "Assistants can send you requests." : "Assistants are told you are closed."}
            </p>
          </div>
          <button
            aria-label={isOn ? "Switch off" : "Switch on"}
            className={`relative h-10 w-20 shrink-0 rounded-full transition-colors ${isOn ? "bg-emerald-600" : "bg-zinc-300"}`}
          >
            <span
              className={`absolute top-1 h-8 w-8 rounded-full bg-white shadow transition-all ${isOn ? "left-11" : "left-1"}`}
            />
          </button>
        </form>
      )}

      <section className={card}>
        <h2 className="text-sm font-semibold uppercase text-zinc-500">Wallet</h2>
        <p className="mt-1 text-4xl font-bold">
          {free} <span className="text-xl font-normal">credits</span>
        </p>
        <p className="text-sm text-zinc-500">
          1 credit = 1 euro. Enough for {Math.max(0, Math.floor(free / fee.credits))} confirmed bookings.
          {balance.held > 0 ? ` ${balance.held} more held for bookings still in the cancel window.` : ""}
        </p>
        <p className="mt-3 text-lg font-semibold" data-testid="fee-line">
          {feeLine(fee.credits)}
        </p>
        <p className="mt-1 text-sm text-zinc-600" data-testid="fee-text">
          {FEE_TEXT}
        </p>
        <p className="mt-1 text-sm text-zinc-600" data-testid="fee-reason">
          {LEVELS[fee.level].label} level ({LEVELS[fee.level].typical}). {fee.reason}{" "}
          {fee.sourceUrl && (
            <a href={fee.sourceUrl} target="_blank" rel="noreferrer" className="text-blue-700 underline">
              See the page
            </a>
          )}
        </p>
        {door.status === "unclaimed" && (
          <p className="mt-1 text-sm text-zinc-600">
            We add {FREE_BOOKINGS * fee.credits} credits for the free bookings when you claim.
          </p>
        )}
        {lower && (
          <form action={askLowerLevel} className="mt-1">
            <input type="hidden" name="doorId" value={door.id} />
            <button className="text-sm text-zinc-600 underline">
              Too high? Move me to the {LEVELS[lower].label.toLowerCase()} level ({LEVELS[lower].credits} euro per
              booking)
            </button>
          </form>
        )}
        {door.status !== "unclaimed" && free < fee.credits && (
          <p className="mt-2 font-semibold text-red-700">Not enough for one booking. New requests are refused.</p>
        )}
        {!unclaimed && (
          <p className="mt-3">
            <TestModeLabel always />
          </p>
        )}
        <form action={topUp} className={unclaimed ? "hidden" : "mt-3 grid grid-cols-3 gap-2"}>
          <input type="hidden" name="doorId" value={door.id} />
          {PACK_SIZES.map((pack) => (
            <button
              key={pack}
              name="pack"
              value={pack}
              className="rounded-xl bg-zinc-900 px-2 py-3 text-center text-white"
            >
              <span className="block text-xl font-semibold">{pack} credits</span>
              <span className="block text-sm text-zinc-300">{pack} euro</span>
            </button>
          ))}
        </form>
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold uppercase text-zinc-500">Requests</h2>
        {recent.length === 0 && <p className="mt-1 text-zinc-500">No requests yet.</p>}
        <ul className="mt-1 divide-y divide-zinc-100">
          {recent.map((b) => (
            <li key={b.id}>
              <Link href={`/r/${b.id}`} className="block py-3">
                <span className="font-semibold">{b.request.what}</span>, {b.request.partySize} people
                <br />
                <span className="text-base text-zinc-600">
                  {formatWhen(b.request.when)} · {STATUS_WORDS[b.status]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <form action={sendTestRequest} className={unclaimed ? "hidden" : "mt-2"}>
          <input type="hidden" name="doorId" value={door.id} />
          <button className="text-base text-zinc-600 underline">Send me a test request</button>
        </form>
      </section>

      {!unclaimed && <Settings door={door} />}
      {!unclaimed && <PaymentField door={door} />}

      <section className={card}>
        <h2 className="text-sm font-semibold uppercase text-zinc-500">What assistants read about you</h2>
        <ul className="mt-2 flex flex-col gap-3">
          {door.facts.map((f, i) => (
            <li key={i}>
              <p>{f.value}</p>
              <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="text-sm text-blue-700 underline">
                {f.sourceUrl.replace(/^https?:\/\//, "")}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Settings({ door }: { door: Door }) {
  const limits = door.limits ?? { maxPartySize: 4, days: ["mon", "tue", "wed", "thu", "fri"], fromHour: 8, toHour: 17 };
  const field = "mt-1 w-full rounded-lg border border-zinc-300 px-3 py-3 text-lg";
  return (
    <form action={saveSettings} className={`${card} flex flex-col gap-4`}>
      <input type="hidden" name="doorId" value={door.id} />
      <h2 className="text-sm font-semibold uppercase text-zinc-500">Your limits</h2>
      <label>
        Largest group
        <input name="maxPartySize" type="number" min={1} defaultValue={limits.maxPartySize} className={field} />
      </label>
      <fieldset>
        <legend>Days you take bookings</legend>
        <div className="mt-1 grid grid-cols-4 gap-2">
          {DAYS.map(([d, label]) => (
            <label key={d} className="flex items-center gap-1 rounded-lg border border-zinc-300 px-2 py-2">
              <input type="checkbox" name="days" value={d} defaultChecked={limits.days.includes(d)} className="h-5 w-5 shrink-0" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-3">
        <label className="flex-1">
          From
          <select name="fromHour" defaultValue={limits.fromHour} className={field}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>{`${h}:00`}</option>
            ))}
          </select>
        </label>
        <label className="flex-1">
          To
          <select name="toHour" defaultValue={limits.toHour} className={field}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h + 1} value={h + 1}>{`${h + 1}:00`}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>How should we reach you?</legend>
        <label className="mt-2 flex items-center gap-3">
          <input type="radio" name="reachBy" value="link" defaultChecked={door.reachBy !== "call"} className="h-5 w-5" />
          A link by text message
        </label>
        <label className="mt-2 flex items-center gap-3">
          <input type="radio" name="reachBy" value="call" defaultChecked={door.reachBy === "call"} className="h-5 w-5" />
          A phone call from our AI assistant
        </label>
        <label className="mt-2 flex items-center gap-3">
          <input type="checkbox" name="formOn" defaultChecked={door.formOn === true} className="h-5 w-5" />
          Requests may be sent through my website form
        </label>
      </fieldset>
      <label>
        Your phone
        <input name="ownerContact" type="tel" defaultValue={door.ownerContact ?? door.phone ?? ""} className={field} />
      </label>
      <button className={`${bigButton} bg-zinc-900 text-white`}>Save</button>
    </form>
  );
}
