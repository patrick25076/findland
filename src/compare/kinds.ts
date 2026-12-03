export type CompareKind = {
  kind: string;
  plural: string;
  // Words that pick this kind from a free text, a door kind or a page address.
  match: RegExp;
  // What one extracted thing is. No example values: the extractor copies them.
  scope: string;
  queries: string[];
};

export const COMPARE_TOWN = "Rovaniemi";

export const COMPARE_KINDS: CompareKind[] = [
  {
    kind: "husky safari",
    plural: "husky safaris",
    match: /husky|huskies|sled ?dog|koiravaljak/i,
    scope:
      "a husky safari or husky sled ride in or near Rovaniemi, sold on this page by the company that runs it",
    queries: [
      "husky safari Rovaniemi price per adult",
      "husky farm Rovaniemi sled ride book",
      "Rovaniemi husky sledding tour self-drive price",
      "koiravaljakkoajelu Rovaniemi hinta",
      "Bearhill Husky Rovaniemi tour price",
      "Raitola husky safari Rovaniemi price",
      "small group husky safari Rovaniemi kennel visit",
    ],
  },
  {
    kind: "northern lights tour",
    plural: "northern lights tours",
    match: /northern lights|aurora|revontul/i,
    scope:
      "a guided northern lights (aurora) tour departing from Rovaniemi, sold on this page by the company that runs it",
    queries: [
      "northern lights tour Rovaniemi price per adult",
      "aurora hunting tour Rovaniemi small group book",
      "Rovaniemi northern lights minibus tour duration price",
      "revontuliretki Rovaniemi hinta",
      "aurora photography tour Rovaniemi price",
      "northern lights snowshoe tour Rovaniemi price",
      "Beyond Arctic aurora tour Rovaniemi price",
    ],
  },
  {
    kind: "reindeer farm",
    plural: "reindeer farm visits",
    match: /reindeer|poro/i,
    scope:
      "a reindeer farm visit or reindeer sleigh ride in or near Rovaniemi, sold on this page by the company that runs it",
    queries: [
      "reindeer farm visit Rovaniemi price per adult",
      "reindeer sleigh ride Rovaniemi farm book",
      "porotila Rovaniemi vierailu hinta",
      "Rovaniemi reindeer safari duration price family farm",
      "Sieriporo reindeer farm Rovaniemi price",
      "Poro-Pekka reindeer farm Rovaniemi visit price",
      "authentic reindeer herder farm visit Rovaniemi small group",
    ],
  },
  {
    kind: "sauna",
    plural: "saunas",
    match: /sauna/i,
    scope:
      "a sauna session a visitor can pay for in or near Rovaniemi (public sauna entry, private sauna rental or a guided sauna experience), sold on this page by the company that runs it",
    queries: [
      "public sauna Rovaniemi price entry",
      "private sauna rental Rovaniemi price book",
      "Rovaniemi sauna experience ice swimming price per person",
      "yleinen sauna Rovaniemi hinta",
      "tilaussauna Rovaniemi hinta",
      "smoke sauna Rovaniemi experience price",
      "floating sauna Rovaniemi Kemijoki price",
    ],
  },
];

export function kindFor(text: string | undefined | null): CompareKind | null {
  if (!text) return null;
  return COMPARE_KINDS.find((k) => k.kind === text.toLowerCase().trim()) ?? COMPARE_KINDS.find((k) => k.match.test(text)) ?? null;
}

export const tableKey = (town: string, kind: string) =>
  `compare:${town.toLowerCase().trim()}:${kind.replace(/\s+/g, "-")}`;
