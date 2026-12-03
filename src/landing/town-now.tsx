import Link from "next/link";
import { connection } from "next/server";
import { townCount } from "./town-count";

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

export async function CountLine() {
  await connection();
  const { town, total, bookable } = await townCount();
  return (
    <p className="fl-count">
      <b>{total}</b> {plural(total, "business", "businesses")} in {town} can now be found by AI assistants.{" "}
      <b className="fl-go">{bookable}</b> {plural(bookable, "takes", "take")} bookings.
    </p>
  );
}

export function CountLineWaiting() {
  return <p className="fl-count">Counting the businesses in Rovaniemi that AI assistants can now find.</p>;
}

export async function TownDots() {
  await connection();
  const { town, total, bookable, dots } = await townCount();
  const quiet = dots.filter((d) => !d.bookable);
  const on = dots.filter((d) => d.bookable);
  return (
    <Link href="/live" className="fl-town" aria-label={`Open the live map of ${town}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" role="img">
        <title>
          {`${total} businesses in ${town}, one dot each. ${bookable} ${plural(bookable, "takes", "take")} bookings.`}
        </title>
        {quiet.map((d) => (
          <circle key={d.id} className="fl-town-dot" cx={d.x * 100} cy={d.y * 100} r={0.75} />
        ))}
        {on.map((d) => (
          <g key={d.id}>
            <circle className="fl-town-ring" cx={d.x * 100} cy={d.y * 100} r={1.6} />
            <circle className="fl-town-on" cx={d.x * 100} cy={d.y * 100} r={1.6} />
          </g>
        ))}
      </svg>
      <TownLegend town={town} />
    </Link>
  );
}

export function TownDotsWaiting() {
  return (
    <Link href="/live" className="fl-town" aria-label="Open the live map of Rovaniemi">
      <svg viewBox="0 0 100 100" aria-hidden="true" />
      <TownLegend town="Rovaniemi" />
    </Link>
  );
}

function TownLegend({ town }: { town: string }) {
  return (
    <span className="fl-legend">
      <span>
        <i />
        One dot per business in {town}
      </span>
      <span>
        <i className="fl-on" />
        Takes bookings from assistants
      </span>
    </span>
  );
}
