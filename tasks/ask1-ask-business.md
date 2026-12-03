owner: Patrick's agent (ask1)
status: done
folders: src/ask, src/app/api/mcp, src/app/chat, tasks
on the demo path: step 2 (the assistant asks the business's own pages before it books)

## What
A new optional read-only tool `ask_business(id, question)` on /api/mcp and on /chat. It answers one question about
one business from that business's own pages, read live by Keenable (site search, then one fetch with a prompt):
the answer, the sentence it came from and the page address, or "their site does not say" with their phone or
email and its source. Cached per business and question for 15 minutes in the shared store. Target under 4 s.

## Proof it works
Eight real questions on four Rovaniemi businesses from the town file, each answer checked by hand against the
page, with times. At least two honest "does not say".

## Result
Shipped: `src/ask/ask-business.ts` (+ tests), shape `src/contracts/ask-answer.ts`, tool `ask_business` on /api/mcp,
used on /chat, note for mcp.findland.app in `tasks/NOTE-for-mcp-server-ask_business.md`. Nothing mocked.
How: 3 Keenable site searches (max 3 results), one fetch of up to 3 pages with prompt + schema. An answer counts only
when its quote is really on the page. A page Keenable cannot answer for is an error, never "does not say".
FAQ, info and terms pages answer before a single tour's page. Cache 15 min per business and question.

Proof, `scripts/ask/prove.mts --fresh` at 15:19, no cache, each quote checked by hand against the page:

| Business | Question | Result | Time |
|---|---|---|---|
| Husky Point | Hotel pickup? | Yes: "Prices include return transport from the centre of Rovaniemi" | 5.5 s |
| Husky Point | Children under 5? | Does not say (page only says not recommended under 2) | 4.5 s |
| Pure Lapland | Open 24 December? | Does not say. Correct, FAQ and info are silent | 1.7 s |
| Pure Lapland | Hotel pickup? | Depends on the tour: "Transfer: 70€ / reservation" (autumn), "Pick-up and drop-off" included (winter) | 4.7 s |
| SUMA Sauna | Towels? | Yes: "provide a towel, bathrobe and sauna slippers" | 2.3 s |
| SUMA Sauna | Groups of 12? | Does not say. Correct, email given | 1.5 s |
| Taava Reindeer Farm | Children under 5? | Terms: "Young infants (under 4 years old) ... must be declared at the moment of booking" | 3.3 s |
| Taava Reindeer Farm | Groups of 12? | FAQ: "limited to 8 guests maximum ... larger group, contact our team" | 1.9 s |

5 of 8 under 4 s. The Keenable fetch with a prompt is 1.2 to 4.4 s of each; the same question again: under 0.6 s.
Live: https://findland.app/api/mcp answered a new question (Polarised Tours pickup) in 2.0 s. /chat shows the answer,
quote and source link. Keenable's answer step was down 15:05 to 15:19 (summary_failed): the tool returned an error then.
