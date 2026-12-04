owner: Patrick's agent (act1)
status: doing
folders: src/act (new), browser/boat, src/app/live, src/app/api/act (new), one small block in src/app/api/mcp, one named exception in src/safety/no-contact.test.ts and new-code.test.ts, src/safety/act-rules.test.ts (new, so `pnpm check` runs it), tasks/act1.md, tasks/NOTE-for-sec1-act1.md, tasks/NOTE-for-mcp-server-act1.md
on the demo path: tonight's pitch, 21:15: a cloud browser books for the traveller and stops for their yes

## What
Findland acts for the traveller. `book_for_me` starts a browser on a boat machine, fills the operator's booking
page, stops on the last page, and presses the final button only after `confirm_booking_run`. Team pass only.

## What the owner must decide (short)

1. **Which real site goes on the approved list.** My advice: Huskypoint's own request form, and no marketplace
   tonight. Reasons and the facts are in "Candidates" below. The list is the setting `ACT_ALLOWED_SITES` on
   Vercel, empty today. To approve Huskypoint the lead sets it to `huskypoint.fi`.
2. **Booking.com and GetYourGuide: I advise against both.** Booking.com's terms forbid exactly this by name
   ("AI-powered assistants ... to make bookings"), and say they may close the account and cancel bookings with
   no refund. GetYourGuide forbids bots and blocked our browser at the door. Quotes below. A signed in session
   would put the owner's own account at that risk. If the owner still wants it, the signed in page is the last
   item of the order of work and I will build it, but I will not put either site on the list myself.
3. **Huskypoint shows no cancellation terms on its page.** So rule c applies: the assistant must tell the
   human "the page shows no free cancellation wording" and the human must say yes again. The page does say the
   request is not a booking until their staff confirm by email, and nothing is paid. The owner should know that a
   real request to Huskypoint reaches real people who will answer by email.
4. **Huskypoint has an invisible Google bot check that runs when Submit is pressed.** We do not solve bot checks.
   If Google shows a picture puzzle after the yes, the run stops and the human finishes in the live window.
   I cannot know which it will be without pressing Submit, and the owner makes the first real confirmation himself.

## Candidates (read only visits, 4 December about 12:00 Finnish time)

How they were read: a headless Chrome on a cloud address, no login. Nothing was typed into a name, email, phone
or card field, nothing was submitted, no cart or hold was made.

### A. Direct operator, no payment: Huskypoint. RECOMMENDED

- Address: https://huskypoint.fi/en/booking/ (one page, a WordPress form, no deep link for date or people)
- What it takes: a booking request. Programme (4 choices, for example "Husky Favorite + transportations
  195€/person"), date, adults, children, first and last name, email, telephone, hotel, the name the room is
  booked under, an optional message. One button: "Submit".
- Date four days out (Wed 9 December) and tomorrow (Sat 5 December): both can be picked in the calendar. The form
  does not check free places: their staff answer by email.
- Price for 3 adults: the form shows prices per person only. Husky Favorite with transport 3 x 195 = 585 euro,
  without 3 x 165 = 495 euro (our sums). Paid now: nothing.
- Cancellation wording on the page: none found, also not on their information and programme pages. The only
  sentence that matters, quoted: "Notice about bookings: Your booking will not take place until we have
  confirmed it personally. Our staff will contact you by email to confirm your dates and other travel info."
- In the way: no login, no card. An invisible Google reCAPTCHA that fires on Submit (see decision 4).

### B. Marketplace with free cancellation and pay later: GetYourGuide. NOT ADVISED

- Addresses: "Rovaniemi: Insider 5 km Husky Self-Drive Tour", from 199 euro per person, listed free on 5 December
  (next free after that 8 and 10 December):
  https://www.getyourguide.com/rovaniemi-l2653/rovaniemi-insider-5km-husky-sledding-tour-t1118458/
  "From Rovaniemi: 2-5km passenger Husky Sleigh Ride", from 170 euro per person, listed free on 9 December:
  https://www.getyourguide.com/rovaniemi-l2653/from-rovaniemi-5km-passenger-husky-sleigh-ride-t434393/
- Cancellation wording on the product pages (from an indexed copy, our browser never saw the page): "Free
  cancellation Cancel up to 24 hours in advance for a full refund" and "Reserve now & pay later Keep your travel
  plans flexible, book your spot and pay nothing today". For tomorrow the 24 hours are gone or nearly gone.
- In the way: the site answered our browser with a refusal (HTTP 403) on the search page and on a product page.
  Viator did the same with a bot check. The last page was not reached, so what it asks for is not verified. Their
  terms mention a card charge for pay later, so a card is probably needed, which our rule d forbids us to type.

### C. Stay with free cancellation and pay at the property: Booking.com. NOT ADVISED

- Search address that keeps the dates when a plain reader opens it:
  https://www.booking.com/searchresults.en-gb.html?ss=Rovaniemi&checkin=2026-12-09&checkout=2026-12-10&group_adults=3&no_rooms=1&group_children=0&nflt=fc%3D2
- 9 to 10 December, 3 adults, free cancellation filter: 26 places listed, the visible ones whole apartments.
  5 to 6 December: 0 places with free cancellation.
- In the way: for our browser the site ran a script check, then dropped the dates and the people and showed no
  room table. The reserve page was not reached, so its fields, the pay at the property wording and the final
  button are not verified. An account is likely needed.

### Recommendation

1. Huskypoint's request form. One page, loads in a cloud browser, no login, no card, nothing paid, stable field
   names. Weak points: no cancellation wording, no live free places, a bot check on Submit.
2. Fallback: our own demo farm (https://findland.app/hankikoira-husky-farm), which already runs end to end with
   a real cloud browser, see "Runs". No real business is involved, so it cannot fail on someone else's change.
   A second real fallback exists (The Local Guy, https://localguiderovaniemi.com/, a plain contact form with no
   bot check) but it is free text only, with no date or people fields.

## What the two marketplaces say about automated use (the owner decides with these)

Read through a text reader on 4 December. Open the pages in a normal browser before quoting them on a slide.

Booking.com, https://www.booking.com/content/terms.en-gb.html
- A15.2: "Booking.com does not authorize the use of automated means or automated assistants (including, but not
  limited to, those that operate by interacting with or otherwise making use of your browser, such as AI-powered
  assistants) to make bookings or reservations using anything on our Platform without the prior, express written
  permission of Booking.com."
- A15.3: "we'll block anyone (and any automated system) we suspect of: ... using automated assistants (including
  AI-powered assistants) to access the Platform without express permission"
- A18.1 and A18.2: "We have the right to stop you from making any bookings, to cancel any bookings you've already
  made, and/or to stop you from using our Platform ... and/or your Account." "If we cancel a booking as a result,
  you will not be entitled to a refund."
- A4.4: "You're responsible for anything that happens with your Account, so don't let anyone else use it"
- Risk to the owner's account, honestly: high. What we would do is named and forbidden. He could lose the
  account and have bookings cancelled without a refund.

GetYourGuide, https://www.getyourguide.com/c/general-terms-and-conditions
- 4.1: "The use of automated systems or software, such as bots, scrapers, spiders, or crawlers, to access,
  extract, copy, or index any content or data from the GetYourGuide Platform without our prior written consent is
  also strictly prohibited."
- 3.4: "If we suspect fraud, or a violation of these Terms and Conditions ... we may restrict or cancel your bookings."
- 4.3: "You ... may not disclose them [the account credentials] to any third party."
- Risk: bookings restricted or cancelled, the account closed with a week's notice.

Both sites offer partner programmes with written permission. That is the honest way in after the hackathon.

## Runs

| Run | When | Where | To the stop | After the yes | Result |
|---|---|---|---|---|---|
| 1 | 4 Dec, from the cloud machine | our demo farm page, real boat browser | 15.2 s | 5.5 s | stopped on the last page with the terms quoted ("Free cancellation up to 24 hours before the start."), pressed "Send booking request" only after the confirm, read the received page, 1 CREEM test credit taken (29 left), 14 screenshots kept, machine deleted |

## Shipped so far
- The run itself: `browser/boat/act-remote.ts` (inside the machine), `browser/boat/act-guard.ts` (the rules there),
  `src/act/` (rules, recipe for the demo farm, driver, CREEM credit). Not reachable from the connector yet:
  the three tools, the watch page and the tests are the next ship.

## Result
(in progress, 4 December)
