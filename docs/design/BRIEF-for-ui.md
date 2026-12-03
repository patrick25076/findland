# Design brief: pages that still need the landing page's look

Written 3 Dec, 15:00. For whoever (person or agent) takes the UI. The landing page at `/` is the reference and
is not to be changed here: dark, aurora-night background, bold wordmark, a serif line under it, pill buttons.
The pages behind it are plain light-grey forms and read like another product.

## Do not change

- What any page does: booking flow, wallet, MCP tools and their result shapes.
- `mcp-server/` and its cards.
- Local runs use the live store: make test bookings only on businesses whose id starts with `door-demo`.

## Pages, in order of how much a judge sees them

| Page | What it is | What is wrong today |
|---|---|---|
| `/live` | The room's screen: map, headline, log, business in focus, wallet, "Tonight" strip, browser view | Must read from three metres. Check density of the log and the cards |
| `/chat` | A guest books by typing; tool calls and the business card show | Reads like a debug screen in places |
| `/claim/[id]` | The owner's main screen: switch, wallet and top-up, limits, how to be reached, what assistants read | Light-grey form. Title says "Create Next App". Says "Your Findland door". Lists the favicon address as if it were a fact. Fee text is four small paragraphs. Test requests clutter the list |
| `/r/[id]` | Owner's confirm page, a phone in one hand: what the guest wants, three big answers | Unstyled |
| `/earnings/[id]` | Confirmed jobs, fees, receipts | Unstyled |
| `/demo-business`, `/demo-business/contact`, the aurora demo business page, `/demo-business/reset` | Our own demo businesses and the reset page | Plain |

## Things seen in a browser today

- The landing page has a horizontal scrollbar at about 1070 px wide.
- Several pages still have the title "Create Next App".
- The word "door" appears in text people read. Say "business" or "profile".
- No not-found page, no empty states.

## Wording rules the rest of the product follows

Plain and short, lead with what the person gets. Never "marketplace", "commission", "platform", "seamless".
The fee line everywhere: "A fixed fee per confirmed booking, 3 euro for most businesses. Your first 5 bookings
are free. Nothing for requests, questions or bookings you decline."

## Two guided pages that would help the pitch

- `/for-owners`: the owner's experience in order with the real screens: find your business, claim it, set
  limits, top up (CREEM test card 4111 1111 1111 1111), a request arrives, you answer, what you paid and why.
- `/try`: the guest's experience: ask in plain words, see businesses with sources, request, watch the owner
  answer, see the confirmation.

## Where things are

Kit for agents: `CLAUDE.md`, `PLAN.md`, `DEMO.md`. Ship with `pnpm ship`. Demo businesses and their reset
steps are in `DEMO.md`. Live addresses are in `PLAN.md` under "Addresses (live)".
