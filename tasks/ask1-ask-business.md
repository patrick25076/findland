owner: Patrick's agent (ask1)
status: doing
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
(filled when done)
