export const GUIDE_CATEGORIES = [
  { key: "flights", label: "Flights", description: "Compare fares, baggage and airport options.", pattern: /flight|airfare|airport|flying/i },
  { key: "trains", label: "Trains", description: "Weigh daytime trains, sleepers and onward travel.", pattern: /train|rail|sleeper/i },
  { key: "stays", label: "Places to stay", description: "Find a base that works for your trip and budget.", pattern: /stay|hotel|accommodation|apartment|cabin|lodging/i },
  { key: "budget", label: "Budget tips", description: "Compare the full cost of your Lapland trip.", pattern: /budget|cost|saving|cheap|afford/i },
  { key: "experiences", label: "Local experiences", description: "Choose tours and activities with useful booking details.", pattern: /husky|reindeer|aurora|experience|tour|sauna|activity|outdoor/i },
  { key: "restaurants", label: "Restaurants", description: "Explore menus and check reservation options.", pattern: /restaurant|food|dining|cafe|café|eat/i },
];
export function guideCategory(article) {
  return (GUIDE_CATEGORIES.find(group => group.pattern.test(article.category)) ??
    GUIDE_CATEGORIES.find(group => group.pattern.test(article.title)) ??
    GUIDE_CATEGORIES.find(group => group.key === "experiences")).key;
}
export function groupGuides(articles) {
  return GUIDE_CATEGORIES.map(group => ({ key: group.key, label: group.label, description: group.description,
    articles: articles.filter(article => guideCategory(article) === group.key) }));
}
export function locationAnchor(city) {
  return "place-" + city.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
