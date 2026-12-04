import { z } from "zod";
import stored from "../../data/towns/rovaniemi.intel.json";

// What travellers learned about Rovaniemi, read once from public pages (scripts/intel) and answered from
// memory: keyword scoring over an index built when the module loads. No model and no network on this path.

export const TOPICS = [
  "husky",
  "reindeer",
  "aurora",
  "snowmobile",
  "santa_claus_village",
  "ice_hotel",
  "sauna",
  "food",
  "getting_around",
  "getting_there",
  "what_to_wear",
  "budget",
  "children",
  "scams_disappointments",
  "booking_tips",
  "crowds_best_time",
  "accommodation",
  "other_activities",
  "practical",
] as const;
export type Topic = (typeof TOPICS)[number];

export type TipSource = {
  url: string;
  site: string;
  title: string;
  kind: string;
  lang: string;
  date?: string;
  dateIs?: string;
  readAt: string;
  quote?: string;
};
export type Tip = {
  id: string;
  text: string;
  topic: string;
  sentiment: string;
  business?: string;
  doorId?: string;
  someTravellersReport?: boolean;
  sourceCount: number;
  pageCount: number;
  newest?: string;
  oldest?: string;
  keywords: string[];
  sources: TipSource[];
  near: string[];
};
type Business = { doorId?: string; name: string; sourceCount: number; pageCount: number; newest?: string; praise: string[]; warnings: string[]; tips: string[] };
type IntelFile = { town: string; builtAt: string; tips: Tip[]; businesses: Business[] };

const file = stored as unknown as IntelFile;
const tips = file.tips;
const byId = new Map(tips.map((t, i) => [t.id, i]));

// ---- words ----------------------------------------------------------------------------------------------
const STOP = new Set(
  ("der die das und oder ist sich ein eine mit von zu im es lohnt wie wo was le la les un une des et ou est en du de pour avec sur vaut el los las y o es un una con por para que se vale il lo gli e o un una con per che si ne ja tai on se kannattaako missa miten " +
    "the a an and or of to in on at for with from by is are was were be been it its this that these those as i we you my our your they them their do does did can could should would will what which who how when where why there here not no yes any some much many very more most than then so if about into over under out up down also just only have has had me us am ok okay please tell know like want anyone anybody someone something anything").split(" "),
);
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
const stem = (w: string) => (w.length > 4 ? w.replace(/ies$/, "y").replace(/(ing|ed)$/, "").replace(/e?s$/, "").replace(/e$/, "") : w);
const words = (s: string) =>
  fold(s)
    .replace(/\b\d+\s*(year|yr|month)s?[ -]old\b/g, "$& child")
    .replace(/\bcentre\b/g, "center")
    .replace(/\b(kids?|children|toddlers?)\b/g, "child")
    .replace(/\blicence\b/g, "license")
    .replace(/\b(huskies|sled ?dogs?)\b/g, "husky")
    .replace(/\bkilometres?\b/g, "km")
    .split(/[^a-z0-9]+/)
    .filter((w) => (w.length > 1 || /\d/.test(w)) && !STOP.has(w))
    .map(stem);

// The words a visitor uses for each topic, in the six languages we read. A hit sets the topic of the question.
const TOPIC_WORDS: Record<Topic, string> = {
  husky: "husky huskies dog dogs sled sledding sledge dogsled mushing musher koiravaljakko schlittenhunde hundeschlitten chiens traineau perros trineo cani slitta",
  reindeer: "reindeer sleigh poro porotila rentier rentiere renne rennes renos reno renna",
  aurora: "aurora auroras northern lights borealis revontulet revontulia polarlichter nordlichter aurores boreales boreale kp",
  snowmobile: "snowmobile snowmobiling skidoo moottorikelkka schneemobil motoneige motos nieve motoslitta",
  santa_claus_village: "santa claus village santapark elves elf joulupukki pajakyla weihnachtsmann weihnachtsmanndorf pere noel papa babbo natale post office arctic circle line",
  ice_hotel: "igloo igloos ice hotel snowhotel snow hotel glass iglu lumihotelli icebar",
  sauna: "sauna saunas avanto ice swimming plunge dip hot tub jacuzzi",
  food: "food eat eating restaurant restaurants dinner lunch breakfast cafe coffee supermarket grocery groceries vegetarian vegan ravintola essen manger comer mangiare salmon drink bar beer",
  getting_around: "bus buses taxi taxis car rental rent drive driving walk walking transport airport shuttle uber bolt parking bussi auto sans voiture sin coche senza",
  getting_there: "flight flights fly train sleeper helsinki vr express arrive arriving juna zug tren treno",
  what_to_wear: "wear wearing clothes clothing pack packing boots gloves mittens layers thermal jacket coat cold freezing temperature overalls suit warm vaatteet kleidung habiller ropa vestirsi",
  budget: "budget cost costs cheap cheaper expensive price prices money save saving afford euro euros hinta kosten prix precio costo",
  children: "kid kids child children toddler toddlers baby babies family families stroller pram lasten lapset kinder enfants ninos bambini",
  scams_disappointments: "scam scams trap traps tourist overrated disappointing disappointed disappointment avoid mistake mistakes regret ripoff rip honest bad worst pettymys enttauscht decu decepcion delusione",
  booking_tips: "book booking booked advance ahead reserve reservation sold out cancel cancellation refund getyourguide viator direct operator operators last minute",
  crowds_best_time: "crowd crowds crowded busy queue queues quiet season december january february march november october christmas peak snow ruuhka",
  accommodation: "hotel hotels staying accommodation airbnb cabin cottage hostel apartment lodge resort treehouse majoitus unterkunft",
  other_activities: "ice fishing snowshoe snowshoeing floating ski skiing arktikum ranua zoo korouoma museum hike hiking ounasvaara skating toboggan",
  practical: "itinerary daylight polar dark sim cash card atm weekend luggage pharmacy language english",
};
// English words put in place of a foreign word that names a topic, so a German or Finnish question finds English tips.
const TOPIC_ENGLISH: Partial<Record<Topic, string>> = {
  husky: "husky sled",
  reindeer: "reindeer",
  aurora: "aurora northern lights",
  snowmobile: "snowmobile",
  santa_claus_village: "santa claus village",
  ice_hotel: "igloo ice hotel",
  what_to_wear: "wear clothes",
  budget: "cost budget",
  children: "children kids",
  scams_disappointments: "disappointing tourist trap",
  getting_around: "bus car",
  getting_there: "train",
  food: "restaurant eat",
  accommodation: "hotel stay",
};
const FIRST_HAND = new Set(["forum", "blog", "review"]);
const WARNING_WORDS = new Set(words("scam scams trap traps avoid mistake mistakes regret disappointed disappointing disappointment overrated bad worst warning warn complaint complaints problem problems ripoff"));
const topicOfWord = new Map<string, Topic[]>();
for (const t of TOPICS) for (const w of words(TOPIC_WORDS[t])) topicOfWord.set(w, [...(topicOfWord.get(w) ?? []), t]);

// Words every page about Rovaniemi uses: they say nothing about whether a tip answers the question.
const GENERIC = new Set(words("rovaniemi lapland finland best good really people traveller travellers say recommend tip tips thing things need want idea worth get go take make farm tour tours safari"));

// ---- index ----------------------------------------------------------------------------------------------
type Doc = { tf: Map<string, number>; len: number; bag: Set<string> };
const docs: Doc[] = tips.map((t) => {
  const tf = new Map<string, number>();
  const add = (text: string, weight: number) => {
    for (const w of words(text)) tf.set(w, (tf.get(w) ?? 0) + weight);
  };
  add(t.text, 1);
  add(t.keywords.join(" "), 1.2);
  add(t.business ?? "", 2);
  add(t.topic.replace(/_/g, " "), 1.5);
  let len = 0;
  for (const v of tf.values()) len += v;
  return { tf, len, bag: new Set(words(t.text)) };
});
const postings = new Map<string, number[]>();
docs.forEach((d, i) => {
  for (const w of d.tf.keys()) {
    const p = postings.get(w);
    if (p) p.push(i);
    else postings.set(w, [i]);
  }
});
const avgLen = docs.reduce((n, d) => n + d.len, 0) / Math.max(1, docs.length);
const idf = (w: string) => {
  const n = postings.get(w)?.length ?? 0;
  return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
};

const businessByKey = new Map<string, Business>();
const nameKey = (s: string) => words(s.replace(/\b(oy|ltd|rovaniemi)\b/gi, "")).join(" ");
for (const b of file.businesses) {
  if (b.doorId) businessByKey.set(b.doorId, b);
  businessByKey.set(nameKey(b.name), b);
}
const businessNames = [...new Set(file.businesses.map((b) => nameKey(b.name)))].filter((n) => n.length >= 5).sort((a, b) => b.length - a.length);

function findBusiness(text: string): Business | undefined {
  const direct = businessByKey.get(text.trim());
  if (direct) return direct;
  const q = ` ${nameKey(text)} `;
  if (q.trim().length < 4) return undefined;
  const exact = businessByKey.get(q.trim());
  if (exact) return exact;
  for (const n of businessNames) if (n.split(" ").some((w) => !topicOfWord.has(w) && !GENERIC.has(w)) && ((n.includes(" ") || n.length >= 7) && (q.includes(` ${n} `) || (q.trim().length >= 7 && ` ${n} `.includes(q))))) return businessByKey.get(n);
  return undefined;
}

// ---- answer shapes --------------------------------------------------------------------------------------
const now = () => Date.now();
const yearsOld = (date?: string) => (date ? (now() - new Date(date.length === 4 ? `${date}-07-01` : date.length === 7 ? `${date}-15` : date).getTime()) / 31_557_600_000 : undefined);
const OLD_YEARS = 2;

function age(date?: string): { date: string | null; age: string; old: boolean } {
  const y = yearsOld(date);
  if (y === undefined || !date) return { date: null, age: "The page shows no date, so this may be old.", old: false };
  const months = Math.max(0, Math.round(y * 12));
  const said = months < 2 ? "this month or last" : months < 12 ? `${months} months ago` : months < 18 ? "about a year ago" : `about ${Math.round(y)} years ago`;
  return { date, age: said, old: y > OLD_YEARS };
}

export function tipView(t: Tip, maxSources = 3) {
  const a = age(t.newest);
  return {
    tip: t.text,
    topic: t.topic,
    // praise, warning or neutral, as the pages meant it.
    feeling: t.sentiment,
    business: t.business,
    doorId: t.doorId,
    // A serious claim about a business is shown only when two separate sites make it, always in these words.
    someTravellersReport: t.someTravellersReport,
    // How many separate sites say this. Two pages of one site count once.
    sourceCount: t.sourceCount,
    newestDate: a.date,
    age: a.age,
    old: a.old || undefined,
    sources: t.sources.slice(0, maxSources).map((s) => ({
      url: s.url,
      site: s.site,
      title: s.title,
      kind: s.kind,
      language: s.lang,
      date: s.date ?? null,
      // experience: when the traveller was there. page: when the page was written or updated.
      dateIs: s.dateIs ?? "not shown on the page",
      readAt: s.readAt,
      // Their words, at most one short quote per page. Everything else is our own wording.
      quote: s.quote,
    })),
    moreSources: t.sources.length > maxSources ? t.sources.length - maxSources : undefined,
  };
}

export const TipsInput = z.object({
  question: z.string().min(2).max(300).describe('What the visitor wants to know, in plain words, best in English, e.g. "is the husky safari worth it with a 4 year old" or "how do I get to Santa Claus Village without a car"'),
  business: z.string().max(120).optional().describe("Only tips about this business: a doorId from find_businesses or its name. Optional"),
  topic: z.enum(TOPICS).optional().describe("Only tips on this topic. Optional"),
});
export type TipsArgs = z.infer<typeof TipsInput>;

const NOTE =
  "These are things travellers and guide writers said on public pages, rewritten in our words. They are experiences and opinions, not checked facts. " +
  "Say them as 'travellers say', show the source link and the date with each one, and say when a tip is old.";

export type Scored = { tip: Tip; score: number };

const maxIdf = Math.log(1 + (docs.length + 0.5) / 0.5);

/** How much of the question the three best tips speak to, 0 to 1, rare words counting more. A word we never saw counts in full. */
function coverage(q: string[], best: Tip[]): number {
  if (best.length === 0) return 0;
  const ds = best.map((b) => docs[byId.get(b.id)!]);
  let all = 0;
  let hit = 0;
  for (const w of new Set(q)) {
    if (GENERIC.has(w)) continue;
    const weight = postings.has(w) ? idf(w) : maxIdf;
    all += weight;
    if (ds.some((d) => d.tf.has(w))) hit += weight;
  }
  return all === 0 ? 1 : hit / all;
}

/** The best tips for a question, best first. Pure and synchronous: this is what plan_weekend and the tool call. */
export function lookupTips(args: { question: string; business?: string; topic?: string; limit?: number }): { hits: Scored[]; business?: Business; topics: Topic[]; covered: number; unknownWords: string[] } {
  const limit = Math.min(Math.max(args.limit ?? 8, 1), 20);
  const asked = words(args.question);
  // A word the index does not hold but that names a topic (Polarlichter, revontulet) is swapped for English words.
  const q = asked.flatMap((w) => {
    const t = topicOfWord.get(w)?.[0];
    return !postings.has(w) && t && TOPIC_ENGLISH[t] ? words(TOPIC_ENGLISH[t]!) : [w];
  });
  const asksForWarnings = asked.some((w) => WARNING_WORDS.has(w));
  const business = args.business ? findBusiness(args.business) : findBusiness(args.question);
  const votes = new Map<Topic, number>();
  for (const w of asked) for (const t of topicOfWord.get(w) ?? []) votes.set(t, (votes.get(t) ?? 0) + 1);
  const topics = [...votes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);

  const score = new Float64Array(docs.length);
  for (const w of new Set(q)) {
    const list = postings.get(w);
    if (!list) continue;
    const weight = idf(w);
    for (const i of list) {
      const d = docs[i];
      const tf = d.tf.get(w)!;
      score[i] += (weight * (tf * 2.2)) / (tf + 1.2 * (0.4 + 0.6 * (d.len / avgLen)));
    }
  }
  const allowed = (t: Tip) =>
    (!args.topic || t.topic === args.topic) && (!args.business || (business ? (t.doorId && t.doorId === business.doorId) || (t.business && nameKey(t.business) === nameKey(business.name)) : false));
  const cand: Scored[] = [];
  for (let i = 0; i < docs.length; i++) {
    const t = tips[i];
    if (!allowed(t)) continue;
    // A business or topic filter with a question that matches nothing still lists that business or topic.
    let s = score[i] || (args.business || args.topic ? 0.5 : 0);
    if (s <= 0) continue;
    if (topics.includes(t.topic as Topic)) s *= 1.4;
    if (business && !args.business && ((t.doorId && t.doorId === business.doorId) || (t.business && nameKey(t.business) === nameKey(business.name)))) s *= 2;
    s *= 1 + 0.2 * Math.log(t.sourceCount);
    // First hand pages (threads, trip reports, reviews) before guides.
    if (FIRST_HAND.has(t.sources[0]?.kind)) s *= 1.15;
    if (asksForWarnings && t.sentiment === "warning") s *= 1.6;
    const y = yearsOld(t.newest);
    s *= y === undefined ? 0.85 : y <= 1 ? 1.1 : y <= 2 ? 1 : y <= 4 ? 0.85 : 0.7;
    cand.push({ tip: t, score: s });
  }
  cand.sort((a, b) => b.score - a.score);

  // Tips close in meaning to the best keyword hits come along (neighbours worked out when the data was built).
  const have = new Map(cand.map((c) => [c.tip.id, c]));
  for (const c of cand.slice(0, 5)) {
    for (const id of c.tip.near) {
      const i = byId.get(id);
      if (i === undefined || !allowed(tips[i])) continue;
      const lift = c.score * 0.3;
      const h = have.get(id);
      if (h) h.score += lift * 0.5;
      else {
        const n = { tip: tips[i], score: lift };
        have.set(id, n);
        cand.push(n);
      }
    }
  }
  cand.sort((a, b) => b.score - a.score);

  // No two tips that say nearly the same, and at most three from one site.
  const chosen: Scored[] = [];
  const perSite = new Map<string, number>();
  const floor = (cand[0]?.score ?? 0) * 0.3;
  for (const c of cand) {
    if (chosen.length >= limit) break;
    if (c.score < floor && chosen.length >= 5) break;
    const bag = docs[byId.get(c.tip.id)!].bag;
    if (chosen.some((o) => { const ob = docs[byId.get(o.tip.id)!].bag; let same = 0; for (const w of bag) if (ob.has(w)) same++; return same / Math.min(bag.size, ob.size) > 0.6; })) continue;
    const site = c.tip.sources[0]?.site ?? "";
    if ((perSite.get(site) ?? 0) >= 3) continue;
    perSite.set(site, (perSite.get(site) ?? 0) + 1);
    chosen.push(c);
  }
  return { hits: chosen, business, topics, covered: coverage(q, chosen.slice(0, 3).map((c) => c.tip)), unknownWords: [...new Set(asked.filter((w) => !GENERIC.has(w) && !postings.has(w) && !topicOfWord.has(w)))] };
}

export const intelSize = () => ({ tips: tips.length, businesses: file.businesses.length, builtAt: file.builtAt });

/** The tool local_tips. */
export async function localTips(input: TipsArgs) {
  const started = performance.now();
  const found = lookupTips(input);
  const { business, topics } = found;
  // Tips on the very topic the question names speak to it, also when they share few words with it.
  const onTopic = topics.length > 0 && found.hits.slice(0, 3).filter((h) => h.tip.topic === topics[0]).length >= 2;
  const covered = onTopic ? Math.max(found.covered, 0.5) : found.covered;
  const filtered = Boolean(input.business || input.topic);
  // The best tip speaks to almost nothing in the question: we hold nothing on it, so we give nothing.
  const hits = !filtered && covered < 0.25 ? [] : found.hits;
  const unknown = !filtered && !onTopic && covered < 0.6 ? found.unknownWords : [];
  const base = {
    question: input.question,
    town: file.town,
    understoodAs: { topics, business: business?.name },
    note: NOTE,
    builtAt: file.builtAt,
    indexed: { tips: tips.length, businesses: file.businesses.length },
  };
  if (input.business && !business) {
    return { ...base, count: 0, tips: [], thin: true, thinWhy: `We hold no traveller tips about "${input.business}". Say so and do not guess. ask_business reads the business's own site.`, lookupMs: Math.round((performance.now() - started) * 10) / 10 };
  }
  // Thin: few hits, or the best hit matches only a small part of the question.
  const thin = hits.length < 3 || (covered < 0.5 && !filtered) || unknown.length > 0;
  return {
    ...base,
    count: hits.length,
    thin: thin || undefined,
    thinWhy: !thin
      ? undefined
      : hits.length === 0
        ? "We hold no traveller tips on this question. Say so plainly and do not fill the gap from general knowledge."
        : `We hold little on this exact question${unknown.length ? ` and no tip that mentions "${unknown.join('", "')}"` : ""}. Say so plainly, offer what is below only if it helps, and do not fill the gap from general knowledge.`,
    tips: hits.map((h) => tipView(h.tip)),
    lookupMs: Math.round((performance.now() - started) * 10) / 10,
  };
}

/** The "travellers say" block for one business: what is praised, what people warn about, tips. Undefined when we hold nothing. */
export function travellersSay(doorId: string, name?: string) {
  const b = businessByKey.get(doorId) ?? (name ? businessByKey.get(nameKey(name)) : undefined);
  if (!b) return undefined;
  const pick = (ids: string[]) =>
    ids
      .map((id) => tips[byId.get(id)!])
      .filter(Boolean)
      .sort((x, y) => y.sourceCount - x.sourceCount || (y.newest ?? "").localeCompare(x.newest ?? ""))
      .slice(0, 3)
      .map((t) => tipView(t, 2));
  return {
    note: "What travellers wrote about this business on public pages, in our words, with links. Opinions, not checked facts. Say 'travellers say' and give the date.",
    sourceCount: b.sourceCount,
    newestDate: b.newest ?? null,
    thin: b.sourceCount < 2 ? "Only one page stands behind this. Say so." : undefined,
    praise: pick(b.praise),
    warnings: pick(b.warnings),
    tips: pick(b.tips),
  };
}
