owner: Ioan's agent
status: done
folders: src/app/live (screen, css, state route), src/app/chat (removed), README.md and DEMO.md (links to /chat only), tasks
on the demo path: the stage screen next to the chat (the owner's side of every booking, live)

## What
Project owner's decision, agreed with Patrick: /chat goes (the connector in Claude or ChatGPT is the way to try
it). /live becomes the owner's live panel in the FindLand brand (night, pixel sky, glass, Bricolage and
Newsreader): the town map, every booking as it moves, the phone call with its transcript, the browser filling the
form, the email, and the activity feed.

## Proof it works
pnpm check green; /live answers 200 and shows a booking moving on a screenshot; /chat redirects to the home page.

## Result
/chat redirects to the home page (307), README and DEMO point to the connector. /live is the owner's panel in the
FindLand look: pixel aurora behind glass, wordmark, Bricolage and Newsreader; "Booking now" with the time, the five
steps (Called or Form sent), a ring while the call is on and the transcript as bubbles; legend without a
"no way to reach" label; town builder only with ?build. Ran: tsc, pnpm check through pnpm ship, screenshots of
findland.app/live at 1600x900 and 1920x1080 after deploy (a real call to the husky farm showed with its transcript).
