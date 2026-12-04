import type { Door } from "@/contracts/door";
import { priceLinesFor, type PricePoint } from "@/prices/outlook";

// A small price history line per tour that has stored readings. Nothing is shown for a business without data.

const W = 96;
const H = 24;
const PAD = 4;
const shortMonth = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} €`;

function Spark({ points }: { points: PricePoint[] }) {
  const t = points.map((p) => new Date(p.snapshotAt).getTime());
  const [t0, t1] = [t[0], t[t.length - 1]];
  const prices = points.map((p) => p.price);
  const [lo, hi] = [Math.min(...prices), Math.max(...prices)];
  const x = (i: number) => (t1 === t0 ? W / 2 : PAD + ((t[i] - t0) / (t1 - t0)) * (W - 2 * PAD));
  const y = (p: number) => (hi === lo ? H / 2 : H - PAD - ((p - lo) / (hi - lo)) * (H - 2 * PAD));
  // A price holds until the next reading shows another one, so the line moves in steps.
  const d = points.map((p, i) => (i === 0 ? `M${x(0)},${y(p.price)}` : `H${x(i)}V${y(p.price)}`)).join("");
  const last = points.length - 1;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Price from ${eur(prices[0])} to ${eur(prices[last])}`} className="shrink-0">
      <path d={d} fill="none" stroke="var(--accent, #52525b)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.snapshotAt}>
          {i === last && <circle cx={x(i)} cy={y(p.price)} r={4} fill="var(--accent, #52525b)" stroke="white" strokeWidth={2} />}
          <circle cx={x(i)} cy={y(p.price)} r={6} fill="transparent">
            <title>{`${eur(p.price)} on ${p.date}`}</title>
          </circle>
        </g>
      ))}
    </svg>
  );
}

export function PriceLines({ door }: { door: Pick<Door, "id" | "website"> }) {
  const lines = priceLinesFor(door.id, door.website).filter((l) => l.points.length >= 2);
  if (lines.length === 0) return null;
  const shown = lines.sort((a, b) => b.points.length - a.points.length).slice(0, 3);
  return (
    <div className="flex flex-col gap-1 text-sm text-zinc-600" data-trust="prices">
      {shown.map(({ offer, points }) => {
        const [first, now] = [points[0], points[points.length - 1]];
        const name = offer.product.replace(/\s*\(.*\)$/, "");
        return (
          <p key={offer.id} className="flex flex-wrap items-center gap-x-2">
            <Spark points={points} />
            <span>
              {name}: {eur(now.price)} in {shortMonth(now.date)}
              {first.price !== now.price ? `, ${eur(first.price)} in ${shortMonth(first.date)}` : `, the same since ${shortMonth(first.date)}`}
              {` (${points.length} readings)`}
            </span>
            <a href={offer.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-zinc-500 underline decoration-[var(--accent)]">
              price page
            </a>
          </p>
        );
      })}
      {lines.length > shown.length && <p className="text-xs text-zinc-500">{lines.length - shown.length} more tours of this business have price history.</p>}
    </div>
  );
}
