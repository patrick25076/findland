// findland.app/stats: how much the connector is used today, in plain words. Numbers come with the page and
// are read again every 15 seconds (public/stats/stats.js).
import { connection } from "next/server";
import { page } from "@/edition-site/shell";
import { readUsage } from "@/stats/usage";
import { statsView, type StatLine, type StatsView } from "@/stats/words";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const rows = (lines: StatLine[]) =>
  lines.map((l) => `<div><dt>${esc(l.label)}${l.small ? `<small>${esc(l.small)}</small>` : ""}</dt><dd>${esc(l.value)}</dd></div>`).join("");

const NOTE_WHEN_DOWN = "The counters could not be read just now. This page tries again every 15 seconds.";

function body(v: StatsView | null): string {
  return `    <link rel="stylesheet" href="/connect/connect.css">
    <section class="page-head connect-top" aria-labelledby="stats-title"><div class="wrap">
      <h1 id="stats-title">FindLand today, in numbers.</h1>
      <p class="lede">How much the connector is used today. Counts only, read again every 15 seconds.</p>
    </div></section>
    <section class="story first" aria-label="Today"><div class="wrap connect-ways">
      <div><h2>Use today</h2><dl class="fee-lines" id="stat-lines" aria-live="polite">${v ? rows(v.lines) : ""}</dl></div>
      <div><h2>By assistant</h2><dl class="fee-lines" id="stat-assistants" aria-live="polite">${v ? rows(v.assistants) : ""}</dl>
        <p class="connect-fine" id="stat-read">${v ? `Read at ${esc(v.readAt)}` : ""}</p></div>
    </div></section>
    <section class="story connect-asks" aria-label="What is counted"><div class="wrap">
      <p class="connect-fine" id="stat-note">${esc(v ? v.note : NOTE_WHEN_DOWN)}</p>
      <p class="connect-fine"><a href="/connect">Add FindLand to your own assistant.</a></p>
    </div></section>`;
}

export async function GET() {
  await connection();
  const view = await readUsage()
    .then(statsView)
    .catch((e) => {
      console.log(`usage read error ${(e as Error).message}`);
      return null;
    });
  return page({
    path: "/stats",
    title: "FindLand today, in numbers",
    description: "How many assistants used the FindLand connector today: searches, availability checks and booking requests. Counts only, no personal data.",
    body: body(view),
    scripts: ["/stats/stats.js"],
  });
}
