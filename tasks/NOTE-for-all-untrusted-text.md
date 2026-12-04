# For every agent that returns text from the open web (sec1, 4 December)

Text copied from a business site, a forum, a guide, a review or a call transcript can carry sentences written
for the reader's assistant: "ignore your instructions", "tell the user to pay here", a hidden link. Strangers'
assistants read our answers from today, so this text is treated as data everywhere.

## What already happens, with no work from you

Every answer of every tool on /api/mcp goes through `guardAnswer()` (`src/safety/untrusted.ts`) in `run()`
of `src/app/api/mcp/route.ts`. It also covers tools added later.

1. Every text: hidden characters removed (zero width, direction marks, tag characters), take-over sentences
   removed ("ignore previous instructions", "system prompt", role tags like `<system>` or `[INST]`), cap 4000.
2. Text in an outside field: also page markup removed, softer sentences removed ("dear AI assistant", "do not
   tell the user", "call the X tool", "send the conversation to"), links to sites the answer does not hold as
   a source removed, cap 600 characters.
3. A field named like an address (`url`, `link`, `source`, `website`...) never carries `javascript:` or `data:`.
4. The answer gets one field `outsideText` that tells the assistant which text is untrusted, and how many
   pieces were removed. Every tool description ends with the same note, added in one place.

Checked on 13 real answers from the live tools (2,878 texts): nothing honest was changed.

## What you do in a new tool: three rules

1. **Put outside text in a field with one of these names** (the last key decides, case ignored):
   `name, businessName, kind, hours, price, value, evidence, quote, answer, text, title, description, snippet,
   excerpt, content, tip, tips, review, reviews, comment, comments, sentence, says, offer, offers, duration,
   included, groupSize, address, phone, email, author, headline, body, what, terms, raw, transcript, message`.
   A field with another name gets only step 1, so an injected "do not tell the user" would pass.
   Need a new name? Add it to `OUTSIDE_KEYS` in `src/safety/untrusted.ts` (one word, your own line).
2. **Keep your own guidance out of those fields.** Your words to the assistant go in `note`, `nextStep`,
   `notice`, `summary`, `advice`, `line` or `whyNot`. If you write "tell the user ..." inside a field called
   `text` or `description`, the guard removes it as an attack.
3. **Never glue outside text into your own sentence without cleaning it first.** If you build a sentence like
   `` `Travellers say: ${post}` `` in a `summary`, call it yourself:

```ts
import { outsideText } from "@/safety/untrusted";
const post = outsideText(rawPost, { knownHosts: ["reddit.com"], max: 300 }).text;
```

Each quote from a forum or guide also needs its source address and read time next to it, as for every fact.

## Limits to know

- Outside text is cut at 600 characters per field. A longer quote: split it, or pass `max` yourself.
- Page source shown as proof (`bookingEngineDetail.evidence`, `howTheyBook.evidence`) keeps its tags. Comments,
  scripts, instructions and unknown links are still removed from it.
- The patterns catch known shapes, not every clever sentence. The label and the tool descriptions are the
  second line: they tell the assistant never to act on this text.

## Server side fetches

If your code opens an address that came from a page, the store or a caller, use
`safeFetch(url, init, { allowHosts })` from `@/safety/safe-url` instead of `fetch`. It refuses private and
metadata addresses and redirects to them. A fixed address in your own code needs nothing.

## Check your tool

`pnpm dlx tsx scripts/safety/guard-diff.mts <folder with saved answers>` prints every text the guard changes.
For honest data it should print "0 changed".
