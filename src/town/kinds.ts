export type Kind = { kind: string; queries: string[] };

export const TOWN_KINDS: Kind[] = [
  { kind: "husky safari", queries: ["husky safari", "husky farm"] },
  { kind: "reindeer farm", queries: ["reindeer farm", "porotila"] },
  { kind: "snowmobile tour", queries: ["snowmobile safari tour"] },
  { kind: "northern lights tour", queries: ["northern lights tour"] },
  { kind: "sauna", queries: ["sauna", "public sauna"] },
  { kind: "restaurant", queries: ["restaurant", "ravintola"] },
  { kind: "guesthouse", queries: ["guesthouse", "cottages accommodation"] },
  { kind: "ski rental", queries: ["ski rental", "suksivuokraamo"] },
  { kind: "taxi", queries: ["taxi", "taksi"] },
  { kind: "plumber", queries: ["putkimies", "LVI putkiliike"] },
  { kind: "electrician", queries: ["sähköasennus sähkömies"] },
  { kind: "hairdresser", queries: ["kampaamo hairdresser"] },
  { kind: "car repair", queries: ["autokorjaamo car repair"] },
  { kind: "photographer", queries: ["valokuvaaja photographer"] },
  { kind: "souvenir shop", queries: ["souvenir shop", "matkamuistomyymälä"] },
];

export const SMALL_TOWN_KINDS: Kind[] = [
  { kind: "restaurant", queries: ["ravintola"] },
  { kind: "plumber", queries: ["putkimies"] },
  { kind: "hairdresser", queries: ["kampaamo"] },
  { kind: "car repair", queries: ["autokorjaamo"] },
];
