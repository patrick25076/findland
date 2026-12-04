// What we search for: topics a visitor asks about, in six languages, plus the most important operators by name.
import { readFileSync } from "node:fs";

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

type Q = { query: string; site?: string; lang: string; topic?: Topic; operator?: string };

const EN: Partial<Record<Topic, string[]>> = {
  husky: ["Rovaniemi husky safari review which farm worth it", "Rovaniemi dog sledding tips how long ride self drive", "ethical husky farm Rovaniemi experience", "husky safari Rovaniemi too short disappointed"],
  reindeer: ["Rovaniemi reindeer farm visit review worth it", "reindeer sleigh ride Rovaniemi tips which farm", "reindeer safari Rovaniemi honest experience"],
  aurora: ["Rovaniemi northern lights tour worth it or see them yourself", "where to see northern lights Rovaniemi without a tour", "Rovaniemi aurora tour review did not see lights refund", "best month northern lights Rovaniemi experience"],
  snowmobile: ["Rovaniemi snowmobile safari review tips driving licence", "snowmobile tour Rovaniemi worth it cold children", "snowmobile safari Rovaniemi insurance deductible damage"],
  santa_claus_village: ["Santa Claus Village Rovaniemi tips queue photo price", "is Santa Claus Village worth it honest review", "Santa Claus Village how long to spend what is free", "SantaPark vs Santa Claus Village which is better"],
  ice_hotel: ["Arctic SnowHotel Rovaniemi review night in ice room", "glass igloo Rovaniemi worth it review", "Snowman World ice restaurant Rovaniemi review"],
  sauna: ["Rovaniemi sauna experience ice swimming review", "best public sauna Rovaniemi tips"],
  food: ["where to eat in Rovaniemi restaurants review reindeer", "Rovaniemi cheap eats supermarket food prices tips", "best restaurants Rovaniemi book ahead"],
  getting_around: ["Rovaniemi without a car bus taxi getting around", "Rovaniemi airport to city centre bus taxi price", "Rovaniemi bus 8 Santa Claus Village timetable tips", "renting a car in Rovaniemi winter driving worth it"],
  getting_there: ["night train Helsinki Rovaniemi review tips cabin", "how to get to Rovaniemi flight or train experience"],
  what_to_wear: ["what to wear in Rovaniemi winter packing list", "Rovaniemi how cold clothes rental thermal suits tips", "Rovaniemi winter boots gloves what I wish I packed"],
  budget: ["Rovaniemi on a budget how much does it cost", "Rovaniemi trip cost breakdown expensive tips save money", "free things to do in Rovaniemi"],
  children: ["Rovaniemi with kids toddlers tips", "Rovaniemi family trip report young children what worked", "Lapland with a baby Rovaniemi cold activities age limits"],
  scams_disappointments: ["Rovaniemi tourist traps to avoid", "Rovaniemi disappointing overrated honest", "mistakes to avoid visiting Rovaniemi", "Rovaniemi tour cancelled refund bad experience"],
  booking_tips: ["Rovaniemi when to book tours in advance sold out December", "Rovaniemi book activities directly or GetYourGuide tips", "Rovaniemi cancellation policy tours weather tips"],
  crowds_best_time: ["best time to visit Rovaniemi crowds December January March", "Rovaniemi in November enough snow experience", "Rovaniemi Christmas week crowded worth it", "Rovaniemi overtourism locals"],
  accommodation: ["where to stay in Rovaniemi city centre or Santa Claus Village", "Rovaniemi hotel review Arctic TreeHouse worth the price", "Rovaniemi Airbnb cabin stay tips"],
  other_activities: ["Rovaniemi ice fishing snowshoeing ice floating review", "Arktikum Ranua zoo Korouoma day trip worth it", "things to do in Rovaniemi besides Santa", "Ounasvaara skiing hiking winter trail Rovaniemi tips"],
  practical: ["Rovaniemi trip report", "Rovaniemi itinerary 3 days what we would do differently", "Rovaniemi travel guide tips first time", "Rovaniemi daylight hours polar night what to expect"],
};

const REDDIT: Partial<Record<Topic, string[]>> = {
  husky: ["Rovaniemi husky safari recommendation", "Rovaniemi husky ethical"],
  reindeer: ["Rovaniemi reindeer farm recommendation"],
  aurora: ["Rovaniemi northern lights tour worth it", "Rovaniemi aurora without tour"],
  snowmobile: ["Rovaniemi snowmobile"],
  santa_claus_village: ["Santa Claus Village worth it", "Rovaniemi Santa Claus Village tips"],
  ice_hotel: ["Rovaniemi glass igloo worth it", "Arctic SnowHotel"],
  sauna: ["Rovaniemi sauna"],
  food: ["Rovaniemi restaurants where to eat"],
  getting_around: ["Rovaniemi without car", "Rovaniemi rent a car winter"],
  getting_there: ["night train Rovaniemi", "Santa Claus Express train"],
  what_to_wear: ["Rovaniemi what to wear December", "Lapland winter clothing rent"],
  budget: ["Rovaniemi budget cost", "Lapland trip expensive"],
  children: ["Rovaniemi with kids", "Lapland with toddler"],
  scams_disappointments: ["Rovaniemi tourist trap", "Rovaniemi disappointed", "Rovaniemi overrated"],
  booking_tips: ["Rovaniemi book tours in advance", "Rovaniemi tour operator recommendation"],
  crowds_best_time: ["Rovaniemi December or January", "Rovaniemi best time to visit", "Rovaniemi November snow"],
  accommodation: ["Rovaniemi where to stay"],
  other_activities: ["Rovaniemi things to do", "Rovaniemi ice fishing"],
  practical: ["Rovaniemi trip report", "Rovaniemi itinerary", "Rovaniemi tips", "Lapland trip report Rovaniemi"],
};

const OTHER: Record<string, Partial<Record<Topic, string>>> = {
  fi: {
    husky: "Rovaniemi huskysafari kokemuksia",
    reindeer: "Rovaniemi porotila kokemuksia",
    aurora: "revontulet Rovaniemi missä näkee vinkit",
    santa_claus_village: "Joulupukin Pajakylä kokemuksia kannattaako",
    food: "Rovaniemi ravintolat suositukset",
    getting_around: "Rovaniemi ilman autoa bussi",
    children: "Rovaniemi lasten kanssa vinkit",
    budget: "Rovaniemi loma hinta edullisesti",
    crowds_best_time: "Rovaniemi turistit ruuhka joulusesonki",
    scams_disappointments: "Rovaniemi turistirysä pettymys",
    practical: "Rovaniemi matkakertomus talvi",
    other_activities: "Rovaniemi tekemistä talvella vinkit",
  },
  de: {
    husky: "Rovaniemi Husky Safari Erfahrungen",
    reindeer: "Rovaniemi Rentierfarm Erfahrungen",
    aurora: "Rovaniemi Polarlichter Tour Erfahrungen lohnt sich",
    santa_claus_village: "Weihnachtsmanndorf Rovaniemi Erfahrungen lohnt sich",
    snowmobile: "Rovaniemi Schneemobil Safari Erfahrungen",
    what_to_wear: "Rovaniemi Winter Kleidung Packliste",
    budget: "Rovaniemi Kosten Reise Budget",
    children: "Rovaniemi mit Kindern Erfahrungsbericht",
    getting_around: "Rovaniemi ohne Auto Bus",
    practical: "Rovaniemi Reisebericht Tipps",
    crowds_best_time: "Rovaniemi beste Reisezeit überlaufen",
    scams_disappointments: "Rovaniemi Touristenfalle enttäuscht",
  },
  fr: {
    husky: "Rovaniemi chiens de traîneau avis",
    reindeer: "Rovaniemi ferme de rennes avis",
    aurora: "Rovaniemi aurores boréales excursion avis",
    santa_claus_village: "village du Père Noël Rovaniemi avis déception",
    what_to_wear: "Rovaniemi comment s'habiller hiver",
    budget: "Rovaniemi budget voyage prix",
    children: "Rovaniemi avec enfants conseils",
    getting_around: "Rovaniemi sans voiture bus",
    practical: "Rovaniemi récit de voyage conseils",
    scams_disappointments: "Rovaniemi piège à touristes déçu",
    snowmobile: "Rovaniemi motoneige avis",
  },
  es: {
    husky: "Rovaniemi trineo de huskies opiniones",
    reindeer: "Rovaniemi granja de renos opiniones",
    aurora: "Rovaniemi auroras boreales excursión opiniones merece la pena",
    santa_claus_village: "Santa Claus Village Rovaniemi opiniones merece la pena",
    what_to_wear: "Rovaniemi qué ropa llevar invierno",
    budget: "Rovaniemi presupuesto cuánto cuesta viaje",
    children: "Rovaniemi con niños consejos",
    getting_around: "Rovaniemi sin coche autobús",
    practical: "Rovaniemi diario de viaje consejos",
    scams_disappointments: "Rovaniemi trampa para turistas decepción",
    snowmobile: "Rovaniemi motos de nieve opiniones",
  },
  it: {
    husky: "Rovaniemi safari husky opinioni",
    reindeer: "Rovaniemi fattoria delle renne opinioni",
    aurora: "Rovaniemi aurora boreale escursione opinioni vale la pena",
    santa_claus_village: "Villaggio di Babbo Natale Rovaniemi opinioni delusione",
    what_to_wear: "Rovaniemi come vestirsi inverno",
    budget: "Rovaniemi quanto costa viaggio budget",
    children: "Rovaniemi con bambini consigli",
    getting_around: "Rovaniemi senza auto autobus",
    practical: "Rovaniemi diario di viaggio consigli",
    scams_disappointments: "Rovaniemi trappola per turisti delusione",
    snowmobile: "Rovaniemi motoslitta opinioni",
  },
};

export function topicQueries(): Q[] {
  const out: Q[] = [];
  for (const [topic, list] of Object.entries(EN)) for (const query of list!) out.push({ query, lang: "en", topic: topic as Topic });
  for (const [topic, list] of Object.entries(REDDIT)) for (const query of list!) out.push({ query, site: "reddit.com", lang: "en", topic: topic as Topic });
  for (const [lang, byTopic] of Object.entries(OTHER))
    for (const [topic, query] of Object.entries(byTopic)) out.push({ query: query!, lang, topic: topic as Topic });
  return out;
}

// Second round: forums, guides, local news on closures and prices, and more questions in each language.
const MORE: [string, string | undefined, string][] = [
  // forums
  ["Rovaniemi husky farm which one", "reddit.com", "en"],
  ["Rovaniemi reindeer or husky if only one", "reddit.com", "en"],
  ["Rovaniemi 3 days itinerary December", "reddit.com", "en"],
  ["Rovaniemi January trip advice", "reddit.com", "en"],
  ["Rovaniemi February March worth it", "reddit.com", "en"],
  ["Rovaniemi solo trip", "reddit.com", "en"],
  ["Rovaniemi honeymoon igloo", "reddit.com", "en"],
  ["Rovaniemi vs Levi vs Saariselka", "reddit.com", "en"],
  ["Rovaniemi vs Tromso northern lights", "reddit.com", "en"],
  ["Lapland tour companies to avoid", "reddit.com", "en"],
  ["Rovaniemi airbnb or hotel", "reddit.com", "en"],
  ["Rovaniemi taxi expensive bus", "reddit.com", "en"],
  ["Rovaniemi clothes rental", "reddit.com", "en"],
  ["Rovaniemi restaurants recommendations locals", "reddit.com", "en"],
  ["Rovaniemi summer visit midnight sun", "reddit.com", "en"],
  ["Rovaniemi snowmobile licence accident", "reddit.com", "en"],
  ["Santa Claus Village queue how long", "reddit.com", "en"],
  ["Rovaniemi locals opinion tourists", "reddit.com", "en"],
  ["Rovaniemi sauna public locals", "reddit.com", "en"],
  ["Rovaniemi ice fishing snowshoe recommend", "reddit.com", "en"],
  ["Rovaniemi car rental winter tires driving", "reddit.com", "en"],
  ["Rovaniemi Christmas trip with kids review", "reddit.com", "en"],
  ["Rovaniemi cancelled tour refund", "reddit.com", "en"],
  ["Rovaniemi forum", "tripadvisor.com/ShowTopic", "en"],
  ["Rovaniemi husky reindeer which company forum", "tripadvisor.com", "en"],
  ["Rovaniemi December forum questions answers", "tripadvisor.com", "en"],
  ["Rovaniemi Lapland trip advice", "ricksteves.com", "en"],
  ["Rovaniemi trip report forum", "flyertalk.com", "en"],
  ["Rovaniemi", "mumsnet.com", "en"],
  ["Lapland Rovaniemi DIY trip", "moneysavingexpert.com", "en"],
  // guides
  ["Rovaniemi", "wikivoyage.org", "en"],
  ["Rovaniemi", "visitrovaniemi.fi", "en"],
  ["Rovaniemi winter tips", "visitfinland.com", "en"],
  ["Rovaniemi", "lonelyplanet.com", "en"],
  ["Rovaniemi", "roughguides.com", "en"],
  ["Rovaniemi travel guide what to know before you go", undefined, "en"],
  ["Rovaniemi local guide hidden gems non touristy", undefined, "en"],
  ["Rovaniemi accessible travel wheelchair", undefined, "en"],
  ["Rovaniemi vegetarian vegan gluten free restaurants", undefined, "en"],
  ["Rovaniemi public sauna swimming hall prices", undefined, "en"],
  ["Rovaniemi luggage storage lockers station", undefined, "en"],
  ["Rovaniemi winter clothing rental shop price per day", undefined, "en"],
  ["Rovaniemi photography tips northern lights camera settings cold", undefined, "en"],
  ["Rovaniemi day trips Ranua Korouoma Pyha Luosto", undefined, "en"],
  ["Rovaniemi nightlife bars", undefined, "en"],
  ["Rovaniemi souvenirs shopping what to buy", undefined, "en"],
  ["Rovaniemi 24 December Christmas Eve what is open", undefined, "en"],
  ["Rovaniemi New Year's Eve what to do", undefined, "en"],
  ["Rovaniemi honest review expectations vs reality", undefined, "en"],
  ["Rovaniemi husky safari self drive vs passenger which to choose", undefined, "en"],
  ["Rovaniemi private northern lights tour vs group bus review", undefined, "en"],
  ["Rovaniemi reindeer farm small family run review", undefined, "en"],
  ["Rovaniemi ice floating review worth it", undefined, "en"],
  ["Rovaniemi snowshoeing ice fishing family review", undefined, "en"],
  ["Arctic TreeHouse Hotel honest review", undefined, "en"],
  ["Santa Claus Holiday Village cabins review", undefined, "en"],
  ["Rovaniemi hostel budget stay review", undefined, "en"],
  // news on closures, prices and crowds
  ["Rovaniemi tourism news", "yle.fi", "en"],
  ["Rovaniemi matkailu", "yle.fi", "fi"],
  ["Rovaniemi overtourism short term rentals rules 2026", undefined, "en"],
  ["Rovaniemi tourists record December flights 2026", undefined, "en"],
  ["Rovaniemi lack of snow tours cancelled", undefined, "en"],
  ["Santa Claus Village prices 2026 changes new", undefined, "en"],
  ["Rovaniemi husky farm closed welfare inspection", undefined, "en"],
  ["Rovaniemi matkailu hinnat nousseet joulu 2026", undefined, "fi"],
  ["Rovaniemi safariyritys konkurssi suljettu", undefined, "fi"],
  ["Rovaniemi lumitilanne safarit peruttu", undefined, "fi"],
  // Finnish
  ["Rovaniemi talviloma kokemuksia vinkit", undefined, "fi"],
  ["Rovaniemi moottorikelkkasafari kokemuksia", undefined, "fi"],
  ["Rovaniemi lasi-iglu kokemuksia kannattaako", undefined, "fi"],
  ["Rovaniemi paikallisen vinkit mihin mennä", undefined, "fi"],
  ["Rovaniemi yöjuna kokemuksia", undefined, "fi"],
  ["Rovaniemi sauna avanto kokemuksia", undefined, "fi"],
  ["Santapark kokemuksia lasten kanssa", undefined, "fi"],
  ["Rovaniemi hiihtoloma Ounasvaara kokemuksia", undefined, "fi"],
  // German
  ["Rovaniemi Glasiglu Erfahrungen lohnt sich", undefined, "de"],
  ["Rovaniemi Dezember Schnee Erfahrungen", undefined, "de"],
  ["Lappland Rovaniemi auf eigene Faust Tipps", undefined, "de"],
  ["Rovaniemi Restaurants Empfehlungen", undefined, "de"],
  ["Rovaniemi Nachtzug Helsinki Erfahrungen", undefined, "de"],
  ["Rovaniemi Sauna Eisbaden Erfahrungen", undefined, "de"],
  ["Rovaniemi Ausflüge buchen vor Ort oder vorher", undefined, "de"],
  ["Rovaniemi Familienurlaub Kleinkind Erfahrungen", undefined, "de"],
  // French
  ["Rovaniemi igloo de verre avis vaut le coup", undefined, "fr"],
  ["Rovaniemi quand partir neige décembre", undefined, "fr"],
  ["Rovaniemi restaurants où manger", undefined, "fr"],
  ["Laponie Rovaniemi par soi-même conseils", undefined, "fr"],
  ["Rovaniemi train de nuit Helsinki avis", undefined, "fr"],
  ["Rovaniemi activités réserver à l'avance ou sur place", undefined, "fr"],
  ["Rovaniemi sauna bain glacé avis", undefined, "fr"],
  ["Rovaniemi voyage en famille retour d'expérience", undefined, "fr"],
  // Spanish
  ["Rovaniemi iglú de cristal opiniones merece la pena", undefined, "es"],
  ["Rovaniemi cuándo ir nieve diciembre", undefined, "es"],
  ["Rovaniemi dónde comer restaurantes", undefined, "es"],
  ["Laponia Rovaniemi por libre consejos", undefined, "es"],
  ["Rovaniemi tren nocturno Helsinki opiniones", undefined, "es"],
  ["Rovaniemi reservar excursiones con antelación", undefined, "es"],
  ["Rovaniemi errores que evitar", undefined, "es"],
  ["Rovaniemi viaje en familia experiencia", undefined, "es"],
  // Italian
  ["Rovaniemi igloo di vetro opinioni vale la pena", undefined, "it"],
  ["Rovaniemi quando andare neve dicembre", undefined, "it"],
  ["Rovaniemi dove mangiare ristoranti", undefined, "it"],
  ["Lapponia Rovaniemi fai da te consigli", undefined, "it"],
  ["Rovaniemi treno notturno Helsinki opinioni", undefined, "it"],
  ["Rovaniemi prenotare escursioni in anticipo", undefined, "it"],
  ["Rovaniemi errori da evitare", undefined, "it"],
  ["Rovaniemi viaggio in famiglia esperienza", undefined, "it"],
];

export function moreQueries(): Q[] {
  return MORE.map(([query, site, lang]) => ({ query, site, lang }));
}

type Door = { id: string; name: string; website?: string; kind?: string; offers?: unknown[] };
const load = (f: string) => (JSON.parse(readFileSync(`data/towns/${f}`, "utf8")).doors ?? []) as Door[];

const TOUR_WORDS = /husky|reindeer|safari|aurora|northern|lapland|arctic|tour|snow|santa|igloo|resort|hotel|sauna|restaurant|adventure|wild|nordic|polar|farm|park/i;

/** The operators that matter most to a visitor: the ones with a price history first, then tour operators by size. */
export function operators(limit = 150): { name: string; doorId?: string }[] {
  const prices = JSON.parse(readFileSync("data/towns/rovaniemi.prices.json", "utf8")).offers as { business: string; doorId?: string }[];
  const seen = new Set<string>();
  const out: { name: string; doorId?: string }[] = [];
  const add = (name: string, doorId?: string) => {
    const key = name.toLowerCase().replace(/\(.*?\)/g, "").trim();
    if (key.length < 4 || seen.has(key)) return;
    seen.add(key);
    out.push({ name: name.replace(/\(.*?\)/g, "").trim(), doorId });
  };
  for (const o of prices) add(o.business, o.doorId);
  // Well known places a visitor asks about by name, whether or not they are in the price file.
  for (const n of ["Lapland Safaris", "Santa Claus Village", "SantaPark", "Arktikum", "Ranua Wildlife Park", "Arctic TreeHouse Hotel", "Santa's Igloos Arctic Circle", "Nova Skyland Hotel", "Arctic Light Hotel", "Santa Claus Holiday Village", "Glass Resort", "Restaurant Nili", "Roka Kitchen & Wine Bar", "Lapland Welcome", "Arctic Lifestyle", "Nordic Unique Travels", "Santa Claus Office", "Snowman World", "Ounasvaara Ski Resort", "Korouoma Canyon", "Arctic Circle Snowmobile Park", "Husky Park", "Santa Claus Reindeer"]) add(n);
  const tours = load("rovaniemi.tours.json")
    .filter((d) => TOUR_WORDS.test(`${d.name} ${d.kind ?? ""}`))
    .sort((a, b) => (b.offers?.length ?? 0) - (a.offers?.length ?? 0));
  for (const d of tours) add(d.name, d.id);
  return out.slice(0, limit);
}

export function operatorQueries(limit = 150): Q[] {
  return operators(limit).map((o) => ({ query: `"${o.name}" Rovaniemi review experience`, lang: "en", operator: o.name }));
}

/** Hosts of the businesses themselves. Their own pages are marketing, not what travellers learned. */
export function businessHosts(): Set<string> {
  const hosts = new Set<string>();
  for (const f of ["rovaniemi.tours.json", "rovaniemi.merged.json"])
    for (const d of load(f)) {
      try {
        if (d.website) hosts.add(new URL(d.website).hostname.replace(/^www\./, "").toLowerCase());
      } catch {}
    }
  // Shared hosts that slipped into website fields are not business sites.
  for (const h of ["facebook.com", "instagram.com", "tripadvisor.com", "visitrovaniemi.fi", "booking.com", "airbnb.com", "google.com"]) hosts.delete(h);
  return hosts;
}
