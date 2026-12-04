import { tagCounts, tagsBuiltAt } from "@/tags/filter";

// Today's classification work in numbers, for /stats. Every number is counted by the build script
// (scripts/keenable/classify.mts) and stored in data/towns/rovaniemi.tags.json. Nothing here is typed by hand.
export function keenableLines(): { label: string; value: string; small?: string }[] {
  const c = tagCounts;
  const n = (x: number) => x.toLocaleString("en-GB");
  return [
    { label: "Pages read with Keenable", value: n(c.pagesRead), small: `${n(c.pagesFailed)} more could not be read` },
    { label: "Businesses classified", value: `${n(c.classified)} of ${n(c.businesses)}`, small: "The rest have no website or their pages state none of the fields" },
    { label: "Facts with their sentence and page", value: n(c.factsSourced), small: "Activity, price, duration, children, pickup, season and more" },
    { label: "Answers thrown away", value: n(c.quotesNotOnPage + (c.readersDisagreed ?? 0)), small: "The sentence was not on the page, or the two readers did not agree" },
    ...(c.openai ? [{ label: "Businesses decided by the OpenAI Decisions API", value: n(c.openai.businessesDecided), small: `Model ${c.openai.model}` }] : []),
  ];
}

export const keenableReadAt = tagsBuiltAt;
