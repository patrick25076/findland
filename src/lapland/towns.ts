// The Lapland towns Findland has files for. One key per town or resort, the municipality kept apart:
// a search for "Levi" and a search for "Kittila" both find the Levi file.
// Rovaniemi has its own older files and is not listed here.

export type LaplandTown = {
  key: string;
  name: string;
  municipality: string;
  centre: { lat: number; lng: number };
  /** Radius in metres of the area read from OpenStreetMap around the centre. */
  radius: number;
  /** Postcodes the company register is asked for (its location filter is the postal city, not the municipality). */
  postcodes: string[];
  /** Other names a traveller or a map uses, lower case, plain letters. */
  aliases: string[];
};

export const LAPLAND_TOWNS: LaplandTown[] = [
  { key: "levi", name: "Levi", municipality: "Kittilä", centre: { lat: 67.8056, lng: 24.8027 }, radius: 7000, postcodes: ["99130"], aliases: ["kittila", "sirkka", "kittilä"] },
  { key: "yllas", name: "Ylläs", municipality: "Kolari", centre: { lat: 67.58, lng: 24.18 }, radius: 11000, postcodes: ["95970", "95999", "95900"], aliases: ["ylläs", "kolari", "akaslompolo", "äkäslompolo", "yllasjarvi", "ylläsjärvi"] },
  { key: "saariselka", name: "Saariselkä", municipality: "Inari", centre: { lat: 68.4166, lng: 27.41 }, radius: 6000, postcodes: ["99830"], aliases: ["saariselkä", "kakslauttanen"] },
  { key: "inari", name: "Inari", municipality: "Inari", centre: { lat: 68.9059, lng: 27.0275 }, radius: 6000, postcodes: ["99870"], aliases: ["inarin"] },
  { key: "ivalo", name: "Ivalo", municipality: "Inari", centre: { lat: 68.6573, lng: 27.539 }, radius: 6000, postcodes: ["99800"], aliases: [] },
  { key: "luosto", name: "Luosto", municipality: "Sodankylä", centre: { lat: 67.15, lng: 26.8 }, radius: 7000, postcodes: ["99555"], aliases: [] },
  { key: "pyha", name: "Pyhä", municipality: "Pelkosenniemi", centre: { lat: 67.0097, lng: 26.9917 }, radius: 7000, postcodes: ["98530"], aliases: ["pyhä", "pelkosenniemi", "pyhatunturi", "pyhätunturi"] },
  { key: "sodankyla", name: "Sodankylä", municipality: "Sodankylä", centre: { lat: 67.4167, lng: 26.6 }, radius: 6000, postcodes: ["99600"], aliases: ["sodankylä"] },
  { key: "kemi", name: "Kemi", municipality: "Kemi", centre: { lat: 65.7369, lng: 24.5636 }, radius: 8000, postcodes: ["94100", "94200", "94300"], aliases: [] },
  { key: "tornio", name: "Tornio", municipality: "Tornio", centre: { lat: 65.8481, lng: 24.1466 }, radius: 7000, postcodes: ["95400", "95430"], aliases: [] },
  { key: "kemijarvi", name: "Kemijärvi", municipality: "Kemijärvi", centre: { lat: 66.7144, lng: 27.4306 }, radius: 6000, postcodes: ["98100"], aliases: ["kemijärvi"] },
  { key: "muonio", name: "Muonio", municipality: "Muonio", centre: { lat: 67.9561, lng: 23.6817 }, radius: 6000, postcodes: ["99300"], aliases: [] },
  { key: "hetta", name: "Hetta", municipality: "Enontekiö", centre: { lat: 68.3822, lng: 23.6208 }, radius: 6000, postcodes: ["99400"], aliases: ["enontekio", "enontekiö", "enontekiӧ"] },
  { key: "kilpisjarvi", name: "Kilpisjärvi", municipality: "Enontekiö", centre: { lat: 69.0467, lng: 20.7922 }, radius: 5000, postcodes: ["99490"], aliases: ["kilpisjärvi"] },
  { key: "utsjoki", name: "Utsjoki", municipality: "Utsjoki", centre: { lat: 69.9075, lng: 27.0286 }, radius: 5000, postcodes: ["99980"], aliases: [] },
  { key: "salla", name: "Salla", municipality: "Salla", centre: { lat: 66.8333, lng: 28.6667 }, radius: 6000, postcodes: ["98900"], aliases: [] },
  { key: "ranua", name: "Ranua", municipality: "Ranua", centre: { lat: 65.9267, lng: 26.5133 }, radius: 6000, postcodes: ["97700"], aliases: [] },
  { key: "pello", name: "Pello", municipality: "Pello", centre: { lat: 66.7753, lng: 23.9611 }, radius: 6000, postcodes: ["95700"], aliases: [] },
  { key: "posio", name: "Posio", municipality: "Posio", centre: { lat: 66.1167, lng: 28.1667 }, radius: 6000, postcodes: ["97900"], aliases: [] },
];

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

const BY_NAME = new Map<string, LaplandTown>();
for (const t of LAPLAND_TOWNS) {
  for (const n of [t.key, t.name, t.municipality, ...t.aliases]) {
    const k = fold(n);
    // A municipality name never takes a resort's key: "Inari" is the village, "Kittila" is Levi.
    if (!BY_NAME.has(k) || n === t.key || n === t.name) BY_NAME.set(k, t);
  }
}
// The municipality names that are not a town of their own point to the town that carries them.
BY_NAME.set("kittila", LAPLAND_TOWNS[0]);
BY_NAME.set("kolari", LAPLAND_TOWNS[1]);
BY_NAME.set("enontekio", LAPLAND_TOWNS.find((t) => t.key === "hetta")!);
BY_NAME.set("pelkosenniemi", LAPLAND_TOWNS.find((t) => t.key === "pyha")!);

export function laplandTown(text: string | undefined): LaplandTown | undefined {
  if (!text) return undefined;
  return BY_NAME.get(fold(text.split(",")[0]));
}

/** The first Lapland town named in a free text such as "husky safari in Levi". Longer names win. */
export function laplandTownInText(text: string): LaplandTown | undefined {
  const words = fold(text).split(/[^a-z0-9]+/).filter(Boolean);
  for (let n = 2; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const t = BY_NAME.get(words.slice(i, i + n).join(" "));
      if (t) return t;
    }
  }
  return undefined;
}

export const isRovaniemi = (text: string | undefined) => fold(text ?? "").split(/[^a-z0-9]+/).includes("rovaniemi");

export const ROVANIEMI_ONLY = "This covers Rovaniemi only for now.";
