New optional read-only tool on https://findland.app/api/mcp: `ask_business`. Please expose it on mcp.findland.app too.
It answers one question about one business only from that business's own website, read live by Keenable, with the quote and the page.

## Name and arguments

`ask_business({ doorId: string, question: string })`. `doorId` comes from `find_businesses`. `question` is 3 to 300 characters.
Annotations: `readOnlyHint: true, openWorldHint: true`. Shape in `src/contracts/ask-answer.ts`, code in `src/ask/ask-business.ts`.

## Result (structuredContent)

```
{
  doorId, name, question,
  stated: boolean,            // true: answer, quote, sourceUrl are set. false: their site does not say
  answer?: string,            // short answer, only from the page
  quote?: string,             // the sentence on the page, checked to be really on it
  sourceUrl?: string,         // the page it came from
  alsoOn?: [{ answer, quote, sourceUrl }],   // other pages of the same site that also answer
  askThem?: [{ way: "phone" | "email", value, sourceUrl? }],   // set when stated is false
  pagesRead: string[], readAt: ISO time, ms: number, cached: boolean,
  line: string                // one sentence to show as is
}
```
On failure (business unknown, Keenable down): `{ error: string }` with `isError: true`. An error never means "does not say".
Takes 1 to 5 seconds. The same business and question come from a 15 minute cache in under half a second.

## Example

`ask_business({ doorId: "door-huskypark-fi", question: "Is hotel pickup included?" })`

```
{ "stated": true,
  "answer": "Yes, pick-up and drop-off are included.",
  "quote": "What is included: Pick-up and drop-off, guidance in English/Finnish, snowshoes, and campfire treats.",
  "sourceUrl": "https://huskypark.fi/activities/pure-lapland-snowy-season/the-magnificent-mystery/",
  "line": "The website of Pure Lapland says: \"What is included: Pick-up and drop-off, ...\" (https://huskypark.fi/...)" }
```

`ask_business({ doorId: "door-huskypark-fi", question: "Do you open on 24 December?" })` gives `stated: false` and
`askThem: [{ way: "phone", value: "+358 44 755 7736", ... }, { way: "email", value: "office@huskypark.fi", ... }]`.
