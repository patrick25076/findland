// Step 1: find every tour and activity operator in and around a town with Keenable SELECT.
// One query per group of kinds. Each asks for companies, not pages, and merges spellings with SEM_NORM.
// Run:  pnpm dlx tsx --env-file-if-exists=.env.local scripts/tours/discover.ts [group ...]
// Raw answers are kept in data/towns/rovaniemi.tours.select.json so a rerun costs nothing.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { select } from "./select";

const OUT = "data/towns/rovaniemi.tours.select.json";
const AT_ONCE = 2;
// The widest queries timed out on 3 December with 11 to 14 searches each: eight is what SELECT answered in time.
const MAX_SEARCHES = 8;
// And at most this many pages per query: the restaurant queries did not finish in 9 minutes without a cap.
const MAX_PAGES = 250;

type Group = { group: string; what: string; searches: string[] };

export const GROUPS: Group[] = [
  {
    group: "husky",
    what: "husky safaris, sled dog rides or husky farm visits",
    searches: [
      "husky safari Rovaniemi", "husky farm Rovaniemi family run kennel", "sled dog tour operators Rovaniemi list",
      "koiravaljakkoajelu Rovaniemi", "best husky sledding companies Rovaniemi review", "Bearhill Husky Rovaniemi",
      "Husky Point Rovaniemi", "Raitola husky farm Rovaniemi", "site:reddit.com Rovaniemi husky ride which company",
      "small ethical husky kennel near Rovaniemi Sinettä Ranua",
    ],
  },
  {
    group: "reindeer",
    what: "reindeer farm visits, reindeer sleigh rides or reindeer safaris",
    searches: [
      "reindeer farm Rovaniemi", "reindeer sleigh ride Rovaniemi operators", "porotila Rovaniemi vierailu", "poroajelu Rovaniemi",
      "family reindeer herder farm visit near Rovaniemi", "Sieriporo reindeer farm", "Poro Farmi Rovaniemi", "Jaakkola reindeer farm",
      "best reindeer experience Rovaniemi review", "Konttaniemi reindeer farm Rovaniemi",
    ],
  },
  {
    group: "snowmobile",
    what: "snowmobile safaris or snowmobile rental",
    searches: [
      "snowmobile safari Rovaniemi", "snowmobile tour operators Rovaniemi list", "moottorikelkkasafari Rovaniemi", "moottorikelkka vuokraus Rovaniemi",
      "snowmobile rental Rovaniemi", "electric snowmobile Rovaniemi", "Lapland Safaris Rovaniemi snowmobile", "Arctic Circle Snowmobile Park",
      "best snowmobile company Rovaniemi review", "Safartica Rovaniemi snowmobile",
    ],
  },
  {
    group: "aurora",
    what: "northern lights tours, aurora hunting trips or photography tours",
    searches: [
      "northern lights tour Rovaniemi", "aurora hunting small group Rovaniemi operators", "revontuliretki Rovaniemi",
      "aurora photography tour Rovaniemi", "photography tours workshops Rovaniemi Lapland photographer guide", "Beyond Arctic Rovaniemi aurora",
      "Wild About Lapland aurora tour", "best northern lights tour company Rovaniemi review", "site:reddit.com Rovaniemi northern lights tour recommend",
      "private aurora guide Rovaniemi local", "valokuvausretki Rovaniemi",
    ],
  },
  {
    group: "winter-activities",
    what: "ice fishing trips, snowshoe walks, ice floating, ice karting, horse riding, fat bike or other guided outdoor activities",
    searches: [
      "ice fishing trip Rovaniemi", "pilkkiretki Rovaniemi", "snowshoe tour Rovaniemi", "lumikenkäretki Rovaniemi", "ice floating Rovaniemi",
      "arctic floating Rovaniemi operator", "ice karting Rovaniemi", "horse riding Rovaniemi winter icelandic horses", "fatbike tour Rovaniemi",
      "wilderness guide Rovaniemi small company hiking", "things to do Rovaniemi winter activities list operators", "Arctic Lifestyle Rovaniemi activities",
    ],
  },
  {
    group: "summer-activities",
    what: "guided summer and autumn outdoor activities: canoeing, river cruises, hiking, fishing, berry picking, midnight sun trips",
    searches: [
      "summer activities Rovaniemi tour operators", "canoeing kayaking Rovaniemi guided", "river cruise Rovaniemi Kemijoki boat", "fishing guide Rovaniemi",
      "hiking tour Rovaniemi midnight sun", "melontaretki Rovaniemi", "kalastusopas Rovaniemi", "jokiristeily Rovaniemi", "SUP rental Rovaniemi",
      "foraging berry picking tour Rovaniemi", "e-bike tour Rovaniemi",
    ],
  },
  {
    group: "rental",
    what: "ski rental, winter clothing rental, outdoor gear rental or bike rental",
    searches: [
      "ski rental Rovaniemi", "winter clothing rental Rovaniemi", "suksivuokraamo Rovaniemi", "thermal overall rental Rovaniemi", "Ounasvaara ski rental",
      "snowboard rental Rovaniemi", "camera rental Rovaniemi northern lights", "fatbike rental Rovaniemi", "välinevuokraus Rovaniemi",
      "where to rent winter clothes Rovaniemi", "Lapland Outdoor rental Rovaniemi",
    ],
  },
  {
    group: "sauna",
    what: "sauna experiences for visitors: public saunas, private sauna rental, ice swimming, smoke sauna, sauna boats",
    searches: [
      "sauna experience Rovaniemi", "private sauna rental Rovaniemi", "savusauna Rovaniemi", "avantouinti sauna Rovaniemi", "ice swimming sauna Rovaniemi tour",
      "tilaussauna Rovaniemi", "floating sauna boat Rovaniemi", "best saunas Rovaniemi visitors", "traditional Finnish sauna evening Rovaniemi", "saunalautta Rovaniemi",
    ],
  },
  {
    group: "santa-family",
    what: "Santa Claus programmes, elf workshops, family and children activities or theme parks",
    searches: [
      "Santa Claus private meeting Rovaniemi", "family activities Rovaniemi children programme", "elf school Rovaniemi", "Santa Claus Village activities operators list",
      "SantaPark Rovaniemi", "Santa Claus Secret Forest Joulukka", "joulupukki tapaaminen Rovaniemi", "kids winter fun Rovaniemi mini snowmobile", "Snowman World Rovaniemi",
      "Christmas House Santa Rovaniemi", "gingerbread workshop Rovaniemi Mrs Claus",
    ],
  },
  {
    group: "transfers",
    what: "taxis, airport transfers, private drivers, minibus or bus charter",
    searches: [
      "taxi Rovaniemi", "airport transfer Rovaniemi private", "taksi Rovaniemi tilaus", "tilausajo Rovaniemi", "minibus charter Rovaniemi",
      "private driver Rovaniemi Levi transfer", "Rovaniemi airport shuttle Santa Claus Village", "bussi tilausajot Rovaniemi", "Lähitaksi Rovaniemi", "VIP transfer Lapland Rovaniemi",
    ],
  },
  {
    group: "stays",
    what: "cabins, cottages, glass igloos, guesthouses, farm stays or other small accommodation (not hotel chains)",
    searches: [
      "glass igloo Rovaniemi", "cabin cottage rental Rovaniemi", "mökki vuokraus Rovaniemi", "guesthouse Rovaniemi family run", "aurora cabin Rovaniemi",
      "small accommodation near Rovaniemi wilderness lodge", "farm stay Rovaniemi", "Apukka Resort Rovaniemi", "Arctic TreeHouse Hotel", "lomamökit Rovaniemi",
      "bed and breakfast Rovaniemi", "igloo hotel Rovaniemi list",
    ],
  },
  {
    group: "restaurants",
    what: "restaurants, cafes or dinner experiences (not fast food chains)",
    searches: [
      "restaurant Rovaniemi", "ravintola Rovaniemi", "best restaurants Rovaniemi Lappish food", "kota dinner Rovaniemi experience", "cafe Rovaniemi",
      "kahvila Rovaniemi", "Restaurant Nili Rovaniemi", "Roka Kitchen Rovaniemi", "fine dining Rovaniemi tasting menu", "lunch Rovaniemi lounas", "where to eat Rovaniemi reindeer",
    ],
  },
  {
    group: "operators",
    what: "tours, safaris or guided activities for visitors (any kind)",
    searches: [
      "tour operators Rovaniemi list", "safari companies Rovaniemi", "ohjelmapalvelut Rovaniemi", "DMC Rovaniemi activities company", "local tour company Rovaniemi family owned",
      "Visit Rovaniemi activities companies", "Nordic Unique Travels Rovaniemi", "Lapland Welcome Rovaniemi", "Wild Nordic Rovaniemi", "Arctic Circle Wilderness Lodge activities",
      "private guide Rovaniemi day trip", "Ranua Sinettä Vikajärvi activities company",
    ],
  },
  // Wider than tours (owner's change, 15:00): every kind of local business.
  {
    group: "restaurants-2",
    what: "restaurants, pizzerias, lunch places, bistros or pubs that serve food (not international fast food chains)",
    searches: [
      "pizzeria Rovaniemi", "lounasravintola Rovaniemi lounaslista", "sushi Rovaniemi", "kebab pizza Rovaniemi", "Arctic Restaurant Rovaniemi",
      "Restaurant Sky Ounasvaara", "Gustav Kitchen Bar Rovaniemi", "Frans Chérie Bistro Rovaniemi", "burger restaurant Rovaniemi local", "vegan vegetarian restaurant Rovaniemi",
      "pub Rovaniemi food live music", "Santa Claus Village restaurants list", "ravintolat Rovaniemi keskusta lista",
    ],
  },
  {
    group: "cafes",
    what: "cafes, bakeries, coffee roasters, tea rooms, bars or nightclubs",
    searches: [
      "kahvila Rovaniemi", "best cafe Rovaniemi", "leipomo Rovaniemi", "bakery cafe Rovaniemi cinnamon bun", "coffee roastery Rovaniemi", "bar Rovaniemi cocktails",
      "yökerho Rovaniemi", "Cafe & Bar 21 Rovaniemi", "Choco Deli Rovaniemi", "Kauppayhtiö Rovaniemi", "konditoria Rovaniemi", "ice bar Rovaniemi",
    ],
  },
  {
    group: "shops",
    what: "local shops: souvenirs, handicrafts, design, outdoor gear, clothing, jewellery, food specialities",
    searches: [
      "souvenir shop Rovaniemi", "matkamuistot Rovaniemi", "handicraft shop Rovaniemi Lappish knives", "design shop Rovaniemi local", "outdoor shop Rovaniemi",
      "käsityöläinen Rovaniemi myymälä", "jewellery Rovaniemi gold silver Lapland", "Marttiini factory shop Rovaniemi", "Lauri Tuotteet Rovaniemi", "reindeer leather fur shop Rovaniemi",
      "local food shop Rovaniemi berries delicacies", "kukkakauppa Rovaniemi", "second hand kirpputori Rovaniemi", "Santa Claus Village shops list",
    ],
  },
  {
    group: "wellness",
    what: "hairdressers, barbers, beauty salons, massage, spa treatments, physiotherapy, tattoo or photography studios",
    searches: [
      "kampaamo Rovaniemi", "parturi Rovaniemi", "kauneushoitola Rovaniemi", "hieronta Rovaniemi", "massage Rovaniemi", "spa treatments Rovaniemi day spa",
      "fysioterapia Rovaniemi", "tatuointi Rovaniemi", "valokuvaaja Rovaniemi studio", "hairdresser Rovaniemi English", "kynsistudio ripsienpidennys Rovaniemi", "jalkahoitola Rovaniemi",
    ],
  },
  {
    group: "trades",
    what: "local services: plumbers, electricians, car repair, tyre shops, cleaning, moving, locksmiths, laundry, pet care, builders",
    searches: [
      "putkimies Rovaniemi", "sähkömies Rovaniemi", "autokorjaamo Rovaniemi", "rengasliike Rovaniemi", "siivouspalvelu Rovaniemi", "muuttopalvelu Rovaniemi",
      "lukkoseppä Rovaniemi", "pesula Rovaniemi", "remonttifirma Rovaniemi", "plumber electrician Rovaniemi", "koirahoitola eläinlääkäri Rovaniemi", "lumityöt kiinteistöhuolto Rovaniemi",
      "car rental Rovaniemi local autovuokraamo",
    ],
  },
];

const quote =(s: string) => `'${s.replace(/'/g, "''")}'`;

export function sql(g: Group): string {
  const norm = `SEM_NORM(operator, 'merge spellings and legal forms of one company')`;
  return `SELECT ${norm} AS operator,
  COUNT(DISTINCT url) AS mentions,
  MODE(website) AS website,
  MODE(activity) AS activity,
  ANY_VALUE(url) AS seen_on
FROM (
  SELECT url, UNNEST(
    SEM_EXTRACT_ALL(
      content,
      ${quote(`a company in or near Rovaniemi, Finland that itself runs ${g.what}`)},
      operator := 'name of the company',
      website := 'web address of the company''s own website, as shown on the page; not a reseller or directory',
      activity := 'kind of activity or service the company offers, a few words'
    ),
    recursive := true
  )
  FROM (
    SELECT url, content
    FROM WEB_SEARCH(
      ${g.searches.slice(0, MAX_SEARCHES).map(quote).join(",\n      ")}
    )
    LIMIT ${MAX_PAGES}
  )
)
WHERE operator IS NOT NULL
GROUP BY ${norm}
ORDER BY mentions DESC`;
}

type Saved = { queries: number; groups: Record<string, { at: string; seconds: number; sql: string; answer: string; pages?: string[] }> };

const PAGE = 60;
// A table too large for one answer comes back as a 3 row preview: read the saved result set page by page.
async function pages(answer: string, group: string): Promise<{ pages: string[]; queries: number }> {
  const id = /result_set_id: (\w+)/.exec(answer)?.[1];
  const total = Number(/total_rows: (\d+)/.exec(answer)?.[1] ?? 0);
  if (!id || !/This is a preview/.test(answer)) return { pages: [], queries: 0 };
  const out: string[] = [];
  let queries = 0;
  for (let offset = 0; offset < total; offset += PAGE) {
    queries += 1;
    out.push(
      await select(
        `SELECT operator, mentions, website, activity, seen_on\nFROM ${id}\nORDER BY mentions DESC, operator\nLIMIT ${PAGE} OFFSET ${offset}`,
        `operators ${group} rows ${offset}+`,
      ),
    );
  }
  return { pages: out, queries };
}

async function main() {
  const read = (): Saved => (existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { queries: 0, groups: {} });
  const only = process.argv.slice(2);
  const todo = GROUPS.filter((g) => (only.length ? only.includes(g.group) : !read().groups[g.group]));
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const g = todo[next++];
      const t0 = performance.now();
      for (let attempt = 0; attempt < 2; attempt++) {
        const q = sql(g);
        let answer: string | undefined;
        let more = { pages: [] as string[], queries: 0 };
        try {
          answer = await select(q, `operators ${g.group}`);
          more = await pages(answer, g.group);
        } catch (e) {
          console.log(`${g.group} failed (try ${attempt + 1}): ${(e as Error).message.slice(0, 300)}`);
        }
        // Read the file again before writing: another run of this script may have saved a group meanwhile.
        const saved = read();
        saved.queries += 1 + more.queries;
        if (answer) saved.groups[g.group] = { at: new Date().toISOString(), seconds: Math.round((performance.now() - t0) / 1000), sql: q, answer, pages: more.pages };
        writeFileSync(OUT, JSON.stringify(saved, null, 1) + "\n");
        if (answer) break;
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  const saved = read();
  console.log(`done: ${Object.keys(saved.groups).length} of ${GROUPS.length} groups saved, ${saved.queries} SELECT queries sent in total`);
}

if (process.argv[1]?.endsWith("discover.ts")) main();
