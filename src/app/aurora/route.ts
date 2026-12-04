// findland.app/aurora: the northern lights outlook for Rovaniemi, the same answer the aurora_outlook tool gives.
import { connection } from "next/server";
import { defaultPlacesDeps, tourPlaces } from "@/aurora/places";
import { auroraOutlook } from "@/aurora/tool";
import { ADD_TO_CLAUDE, page } from "@/edition-site/shell";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const link = (url: string | undefined, text: string) =>
  url && /^https?:\/\//.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener nofollow">${esc(text)}</a>` : esc(text);
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const readAt = (iso?: string) => (iso ? `read ${timeFmt.format(new Date(iso))}` : "");

const STYLE = `<style>
.aurora .wrap{max-width:1180px}
.aurora .page-head h1{max-width:18ch;font-size:clamp(2.4rem,4.6vw,4.6rem)}
.aurora .lede{max-width:60ch}
.au-now{margin-top:1.2rem;color:var(--quiet);max-width:80ch;font-size:.95rem}
.au-nights{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:18px;padding:0;margin:0;list-style:none}
.au-night{border:1px solid var(--line);border-radius:18px;padding:22px;background:#0c1116b8}
.au-night h3{font:500 .85rem var(--ui);color:var(--quiet);text-transform:uppercase;letter-spacing:.06em}
.au-chance{font:800 2.3rem/1.05 var(--display);margin:.5rem 0 .2rem;color:var(--aurora)}
.au-chance.c-low,.au-chance.c-very-low,.au-chance.c-none,.au-chance.c-unknown{color:#c9cfd6}
.au-num{color:var(--quiet);font-size:.9rem}
.au-advice{font:400 1.15rem/1.4 var(--text);margin:1rem 0}
.au-facts{margin:0;font-size:.9rem}
.au-facts div{display:flex;gap:.8rem;justify-content:space-between;padding:.5rem 0;border-top:1px solid var(--line)}
.au-facts dt{color:var(--quiet);white-space:nowrap}.au-facts dd{margin:0;text-align:right}
.au-src,.au-src a{color:#8f9aa3;font-size:.78rem}.au-src a,.au-list a,.au-text a{text-decoration:underline;text-underline-offset:3px}
.au-sec{border-top:1px solid var(--line);padding:clamp(40px,5vw,72px) 0}
.au-sec h2{font:800 clamp(1.7rem,2.6vw,2.6rem)/1.05 var(--display);letter-spacing:-.03em;margin-bottom:1rem}
.au-text{max-width:80ch;color:#cdd3cd;margin:.6rem 0}
.au-list{list-style:none;padding:0;margin:1rem 0;display:grid;gap:0;max-width:980px}
.au-list li{display:flex;flex-wrap:wrap;gap:.3rem 1rem;justify-content:space-between;padding:.8rem 0;border-top:1px solid var(--line)}
.au-list small{color:var(--quiet);flex-basis:100%}
.au-table{border-collapse:collapse;width:100%;max-width:820px;font-size:.92rem}
.au-table th,.au-table td{text-align:left;padding:.5rem .6rem;border-top:1px solid var(--line)}
.au-table th{color:var(--quiet);font-weight:500}.au-table .best td:first-child{color:var(--aurora)}
.au-warn{border:1px solid #d9b96a66;border-radius:12px;padding:.8rem 1rem;color:#ecd9a6;max-width:80ch;margin:1rem 0}
</style>`;

type Out = Exclude<Awaited<ReturnType<typeof auroraOutlook>>, { error: string }>;
type Night = Out["nights"][number];

function nightCard(n: Night): string {
  const facts: [string, string][] = [];
  if ("bestHours" in n && n.bestHours) facts.push(["Best hours", `${esc(n.bestHours.from)} to ${esc(n.bestHours.to)}`]);
  if ("cloud" in n && n.cloud) facts.push(["Cloud then", `${n.cloud.inBestHours.meanPercent} % (${esc(n.cloud.inBestHours.words)})`]);
  if ("numbers" in n && n.numbers?.kp !== undefined) facts.push(["Activity", `Kp ${n.numbers.kp}, needs ${n.numbers.kpNeededOverhead}`]);
  if (n.darkness.darkHours) facts.push(["Dark", `${esc("darkFrom" in n.darkness ? n.darkness.darkFrom : "")} to ${esc("darkTo" in n.darkness ? n.darkness.darkTo : "")}`]);
  facts.push(["Moon", esc(n.darkness.moon.line.replace(/^Moon: /, "").replace(/\.$/, ""))]);
  const sources = [
    "kpSource" in n && n.kpSource ? `${link(n.kpSource.sourceUrl, "Kp: NOAA")} ${readAt(n.kpSource.readAt)}` : "",
    "cloud" in n && n.cloud && "sourceUrl" in n.cloud ? `${link(n.cloud.sourceUrl, "Cloud: FMI")} ${readAt(n.cloud.readAt)}` : "",
    "Sun and moon: computed",
  ].filter(Boolean);
  return `<li class="au-night"><h3>${esc(n.label)}${n.rough ? " · rough outlook" : ""}</h3>
        <p class="au-chance c-${esc(n.chance.replace(/ /g, "-"))}">${esc(n.chance[0].toUpperCase() + n.chance.slice(1))}</p>
        <p class="au-num">${esc(n.chanceLine.replace(/^[^:]+: /, ""))}</p>
        <p class="au-advice">${esc(n.advice)}</p>
        <dl class="au-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
        <p class="au-src">${sources.join(" · ")}</p></li>`;
}

function placesBlock(o: Out): string {
  const p = o.tours.placesTonightAndTomorrow;
  if (!p) return "";
  if (p.status !== "done") return `<p class="au-text">${esc(p.line)}</p>`;
  return `<p class="au-text"><b>Places for ${p.people} people tonight and tomorrow</b>, read from each operator's own booking calendar at ${timeFmt.format(new Date(p.readAt))}. Seats are not held and can sell.</p>
      <ul class="au-list">${p.checked
        .map(
          (c) =>
            `<li><span><b>${esc(c.business)}</b>: ${link(c.bookingUrl, c.tour)}</span><span>${c.nights.some((n) => n.available) ? "has places" : "no places read"}</span><small>${c.nights.map((n) => esc(n.line)).join(" ")} ${link(c.sourceUrl, "source")}</small></li>`,
        )
        .join("")}</ul>`;
}

function body(o: Out): string {
  const full = o.nights.filter((n) => !n.rough);
  const rough = o.nights.filter((n) => n.rough);
  const t = o.threshold;
  const tours = "tours" in o.tours ? o.tours : undefined;
  const spots = o.darkSpots;
  return `${STYLE}
    <section class="page-head" aria-labelledby="au-title"><div class="wrap">
      <h1 id="au-title">Northern lights in ${esc(o.place)}, night by night.</h1>
      <p class="lede" style="margin-top:1.2rem">${esc(o.nights[0].advice)}</p>
      <p class="au-now">${esc(o.now.line)} ${o.now.nowcast ? link(o.now.nowcast.sourceUrl, "NOAA") : ""} ${o.now.magnetic ? link(o.now.magnetic.sourceUrl, "FMI") : ""}</p>
      ${o.missingLine ? `<p class="au-warn">${esc(o.missingLine)}</p>` : ""}
    </div></section>
    <section class="au-sec" style="border-top:0;padding-top:0" aria-label="The next nights"><div class="wrap">
      <ul class="au-nights">${full.map(nightCard).join("")}</ul>
      ${
        rough.length
          ? `<h2 style="margin-top:2.5rem">After that, only a rough outlook.</h2>
      <p class="au-text">NOAA gives one Kp number per day this far ahead. Treat these as a hint, not a forecast.</p>
      <ul class="au-nights">${rough.map(nightCard).join("")}</ul>`
          : ""
      }
      <p class="au-text">${esc(o.note)}</p>
    </div></section>
    <section class="au-sec" aria-labelledby="au-kp"><div class="wrap">
      <h2 id="au-kp">${esc(o.place)} needs Kp ${t.kpForOverhead}, not Kp 5.</h2>
      <p class="au-text">${esc(t.line)}</p>
      <p class="au-text">${esc(t.local)}</p>
      <p class="au-src">${t.sources.map((s) => `${link(s.url, s.publisher)} (${esc(s.about)}, ${readAt(s.readAt)})`).join(" · ")}</p>
    </div></section>
    ${
      tours && tours.tours.length
        ? `<section class="au-sec" aria-labelledby="au-tours"><div class="wrap">
      <h2 id="au-tours">Aurora tours in ${esc(o.place)}.</h2>
      ${placesBlock(o)}
      <p class="au-text">${tours.count} businesses here sell one. These are 8 of them, the ones whose main trade is aurora tours first, then by name. ${esc("whichNights" in tours ? tours.whichNights.split(". ")[0] : "")}.</p>
      <ul class="au-list">${tours.tours
        .map((x) => `<li><span><b>${esc(x.business)}</b>: ${link(x.source ?? x.link, x.offer)}</span><span>${esc(x.price ?? "no price on the page")}</span><small>${link(x.link, x.link ?? "")} · ${readAt(x.readAt)}</small></li>`)
        .join("")}</ul>
      <p class="au-text">To compare all prices or book one, ask your assistant with FindLand added: <a href="${ADD_TO_CLAUDE}" target="_blank" rel="noopener">add FindLand to Claude</a>.</p>
    </div></section>`
        : ""
    }
    ${
      spots.spots.length
        ? `<section class="au-sec" aria-labelledby="au-spots"><div class="wrap">
      <h2 id="au-spots">Three free dark spots near town.</h2>
      <p class="au-text">${esc("why" in spots ? spots.why : "")}</p>
      <ul class="au-list">${spots.spots
        .map((s) => `<li><span><b>${esc(s.name)}</b>, ${esc(s.type)}</span><span>${s.kmFromCentre} km, ${esc(s.direction)}</span><small>${esc(s.townLights)} · ${link(s.map, "map")} · ${link(s.sourceUrl, "Lipas register")} ${readAt(s.readAt)}</small></li>`)
        .join("")}</ul>
      <p class="au-text">${esc("whatIsThin" in spots ? spots.whatIsThin : "")}</p>
    </div></section>`
        : ""
    }
    <section class="au-sec" aria-labelledby="au-season"><div class="wrap">
      <h2 id="au-season">When should I come?</h2>
      <p class="au-text">${esc(o.season.line)}</p>
      <p class="au-text">${esc(o.season.usualHours)}</p>
      <table class="au-table"><thead><tr><th>Month</th><th>Nights that get dark</th><th>Dark hours per night</th><th>Aurora nights if every night were clear</th></tr></thead>
      <tbody>${o.season.months
        .map((m) => `<tr${m.fmiBestMonth ? ' class="best"' : ""}><td>${esc(m.month)} ${m.year}${m.fmiBestMonth ? " (FMI: best)" : ""}</td><td>${m.darkNights}</td><td>${m.darkHoursPerNight}</td><td>${m.darkNights ? (m.auroraNightsIfEveryNightWereClear.from === m.auroraNightsIfEveryNightWereClear.to ? m.auroraNightsIfEveryNightWereClear.to : `${m.auroraNightsIfEveryNightWereClear.from} to ${m.auroraNightsIfEveryNightWereClear.to}`) : "0"}</td></tr>`)
        .join("")}</tbody></table>
      <p class="au-text">${esc(o.season.whatIsThin)} ${esc(o.season.age)}</p>
      <p class="au-src">${o.season.sources.map((s) => `${link(s.url, s.publisher)} (${esc(s.about)}, ${readAt(s.readAt)})`).join(" · ")}</p>
    </div></section>
    <section class="au-sec" aria-labelledby="au-sources"><div class="wrap">
      <h2 id="au-sources">Where the numbers come from.</h2>
      <ul class="au-list">${o.sources.map((s) => `<li><span>${link(s.sourceUrl, s.source)}</span><span>${esc(s.licence)}</span><small>${readAt(s.readAt)}</small></li>`).join("")}
      <li><span>Sun and moon</span><span>computed here</span><small>Standard short formulas for the position of the sun and the moon. ${esc(o.nights[0].darkness.rule)}.</small></li></ul>
      <p class="au-text">Page made ${timeFmt.format(new Date(o.asOf))} Finnish time. Feeds are read again every 15 minutes (now) and every hour (forecasts).</p>
    </div></section>`;
}

export async function GET() {
  await connection();
  // The page waits only 1.5 seconds for the calendars. A read that takes longer goes on and shows on the next load.
  const o = await auroraOutlook({ nights: 6 }, { places: (nights, people) => tourPlaces(nights, people, defaultPlacesDeps(1500)) });
  if ("error" in o) return new Response("The aurora outlook could not be built right now.", { status: 503 });
  return page({
    path: "/aurora",
    title: "Northern lights in Rovaniemi tonight: chance, best hours, cloud and moon",
    description:
      "The northern lights outlook for Rovaniemi for the next nights: the chance with the numbers behind it, best hours, cloud, darkness and one sentence of advice. Sources: NOAA and the Finnish Meteorological Institute.",
    body: body(o),
    bodyClass: "aurora",
  });
}
