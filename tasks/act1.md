## STAGE CHECK (4 Dec 2026, 18:44 Finnish): BOT CHECK SHOWED, I STOPPED. NO FURTHER RUN.
- The one check run went through the public connector (https://mcp.findland.app/mcp, book_for_me, gyg-husky-sleigh, 2027-02-13, 10:30, 2 people, Patrick Neicu, team pass). The tool answered in 1.6 s with the run and the watch address. After about 15 s the run stopped with status handed_over: "The page asks to prove a human is there (a bot check)". I did not retry. I cancelled the run (status cancelled). Nothing was confirmed or pressed.
- NOT measured, because the run ended before I could open it: seconds to the first picture, frames a second of the live picture, seconds to the stop, share link on a second browser, payment page with only the card fields hidden. I did not invent numbers. Earlier measured: the machine makes about 4 pictures a second, the stream sends about 4 a second; direct runs reached the stop in about 30 s, the search start in 56.9 s (no bot check on those).
- Watch address works without a key (https://findland.app/live/run?id=<runId>, the connector gives it as watchUrl); I read its status through get_booking_run, I did not look at the page itself.
- THE STAGE, five lines:
  1. In ChatGPT type word for word: "Book the husky sleigh ride in Rovaniemi for 2 adults on 13 February 2027 at 10:30, guest name Patrick Neicu." (the tool needs the time, so say it.)
  2. The watch link appears in ChatGPT's answer (watchUrl) right after the tool call; it opens the live browser at once.
  3. Projector: open that watch link on the projector laptop (press "Share this view for 10 minutes" and open the share address there if the laptop is not the owner's).
  4. Say yes only when the run says it stopped before the last button and shows the price and free cancellation; the yes is for that run only and lasts 10 minutes.
  5. If the bot check or the bank approval shows, the owner clicks the check or approves in the banking app by hand in the live window; if the site refuses again, play video/out/screen-motion.mp4 from the repository.
- Warning: the bot check showed again today on a live run, so on stage it is likely. Have the owner click the check once just before the pitch, and have screen-motion.mp4 ready.

**17:24 Finnish: THE RECORDING IS DONE. Files: ~/work/findland-video/out/screen-real.mp4 (47.97 s real time) and ~/work/findland-video/out/screen-2x.mp4 (24 s, exactly 2x), 1920x1080, thin line at the bottom, no other drawing.**
1) The live book_for_me run (gyg-husky-sleigh, 13 Feb 2027, 10:30, 2 adults, Patrick Neicu, run_612cfda9046223b32596da3d1ea3f467) reached the stop in **56.9 s** from the tool call (direct address before: about 30 s; the search start adds about 20 s: the ticket page opened at 25 s, not 5 s). No bot check. I cancelled the run; nothing was pressed. Honest notes: the search was typed ("husky sleigh ride Rovaniemi") but Enter opened the date picker on the home page instead of the results, so after the 10 s the tour address opened directly (once, no retry). The date comes from the address, not from clicks in the calendar. The recording is the browser's own view (1911x849), so the picture has black bands; 20 frames were dropped by the hiding check, and at the stop the browser flickered (blank repaints), so those frames were left out and the last good picture stays on screen.
2) Card and contact hiding: I looked at the distinct frames of the recording from the checkout on (every frame that differs from the one before) on contact sheets made on the machine before anything left it, plus a strip of the whole video: no card digit, no email, no phone in any of them (card fields show "card hidden", name on card and contact details are dark bars). Only the name Patrick Neicu shows. The payment page shows: tour, Saturday 13 February 2027 10:30, 2 adults, Pay later, Due now EUR 0.00, free cancellation, Complete booking. I did not read the early frames (home page, search, tour page) one by one: they carry no card or contact data.
3) NOT measured: the frames per second of the watch page and the share view (it needs another run; I did none without the lead's word). Projector: open the run's watch page, press "Share this view for 10 minutes", open that address on the projector laptop. The stream sends a new frame about 4 times a second (the machine takes about 4 a second).

**17:18 Finnish: PASSED received. Search start is now the default for the husky tour (10 s at most, then the tour address, once), own old GetYourGuide tabs closed at the start. Starting the ONE recording run now.**

**17:12 Finnish: BOT CHECK on GetYourGuide again, run stopped by itself after 12 s through the live book_for_me (run_94b6d109468a3020e4672f1a6a6c64ab, cancelled by me, nothing pressed). I do not retry. The owner clicks the check once in the window at /live/session; then say 'passed' and I do the ONE recording run (with the search start), no more.**

**17:10 Finnish: recording build shipped (screen recording on the machine, card hidden at the source, search start for the recording only). Real run for the recording comes next, through the live book_for_me.**

**LIVE VIEW + CARD ONLY HIDDEN (15:50 Finnish time), shipped, two parts.**
1) The payment page now shows as it is (tour, date, adults, total, Pay later, cancellation words, Complete booking). Only the four card fields (the provider's frames and the name field, made invisible on the machine's own page with a "card hidden" label) and email/phone text are hidden, before the card is typed; if hiding cannot be confirmed, nothing is typed. Before each frame leaves the machine the page confirms the hiding; otherwise that one frame is the plain "Payment step, hidden" panel. The bank approval frame is shown to him, no picture while it is there. **Proof status: tested on a local fake payment page with a dummy card (hidden, screenshot checked). NOT yet proven with ten frames on GetYourGuide: my one visit met the bot check after 6.5 s, so I stopped and did not retry. The owner needs to pass the check by hand again, then I do the one visit.**
2) The watch page and the share view now show a moving picture (the machine takes about 4 frames a second; a stream of them to the page), the picture is the hero (wider column, steps narrow beside it or under on a phone), LIVE only while the run works; finished or cancelled shows the still picture and the replay button. ChatGPT's screenshotUrl is the same machine picture, so it has the same hiding.

**BOOKED (15:23 Finnish time). The second try went through. Reference GYGG45B33WF7.** Arktikum Science Centre and Museum Entry Ticket, Saturday 10 April 2027, 1 adult, EUR 22.00, operated by Arktikum. The bank approval worked: yes at 15:22:25, Complete booking pressed 41.6 s after the tool call (30 s to the stop, then the bank step), the confirmation page opened about 61 s after the yes. His bookings page says: "Reserved", "Booking reserved: your card will be charged on Apr 7, 2027", "Pending charge EUR 22.00". **Nothing is charged today. The charge date is 7 April 2027: the owner cancels it himself in GetYourGuide (Bookings, this booking) before then.** I did not cancel. First try: the page showed no error and no confirmation, the bank's approval frame (secure2gw.ro/way4acs/challenge) was waiting behind my cover, and his bookings page showed nothing booked (no double booking). A CREEM test credit was taken for this booked run.

**PRESSING NOW at 15:21 (Finnish time), approve in your bank app.** Second try, same booking (Arktikum, 10 April 2027, 1 adult, Pay later, EUR 22.00). First try: his bookings page showed nothing booked (Upcoming empty, Past only the earlier cancelled one), so there is no double booking. The browser waits up to 3 minutes for the approval.

owner: Patrick's agent (act1)
status: done
folders: src/act (new), browser/boat, src/app/live, src/app/api/act (new), one small block in src/app/api/mcp, one named exception in src/safety/no-contact.test.ts and new-code.test.ts, src/safety/act-rules.test.ts (new, so `pnpm check` runs it), tasks/act1.md, tasks/NOTE-for-sec1-act1.md, tasks/NOTE-for-mcp-server-act1.md
on the demo path: tonight's pitch, 21:15: a cloud browser books for the traveller and stops for their yes

# FULL RUN RESULT (15:15 Finnish time): NOT booked yet. The bank asked for an approval (3-D Secure) and it is waiting.

**Masking proof: DONE.** Ten frames of the machine's real screen on the payment page (one every 0.7 s), run 2: all ten show only "Payment step, hidden", no field, no digit, no email, no phone (run 1 had a half-painted screen, so I made the cover hide the whole page body and not just paint a panel on top).
**Full run (Arktikum, Saturday 10 April 2027, 1 adult, Pay later, EUR 22.00, his saved card typed by the helper, all four fields "yes"):** 24.7 s from the tool call to the stop, yes sent, **Complete booking pressed once at 27.8 s**. The page did NOT show a confirmation and shows no error text. Behind the page there is a frame from the bank's own approval service (`secure2gw.ro/way4acs/brw/challenge`): the bank asks for a 3-D Secure approval. His bookings page (Upcoming) is still empty, so **nothing is booked and nothing is charged**. My cover had hidden that bank step, so he could not see it: I stopped the run script (no more pictures of that page), lifted the cover in his tab and brought the tab to the front ("Payment Checkout" tab, address now shows /bank-step). **Owner: look at that tab in the window and approve with the bank, now if it is still open.** The hold is about 30 minutes from 13:10 UTC.
**What I changed for next time (shipped):** when a frame from another site (the bank) is on the payment page the cover steps aside for that frame only, and no picture is taken while it is there. The run waits up to 3 minutes for the approval, then hands over and says so. I do not press anything again and I do not get round the approval. The first 3-D Secure of a new card is the bank's: a stage run may meet it again, so the owner must be at his phone or window for the yes step.
**Times:** start to stop 24.7 s (earlier proof runs 25.9 s and 26.5 s). Visits to GetYourGuide so far after "passed": 2 proof runs, 1 full run, 1 bookings page. No bot check came.

# STATE (14:46 Finnish time): built and shipped, waiting for "passed" before the first visit to GetYourGuide

**Shipped, no site visit needed:** (1) the stage recipe: husky sleigh ride t434393, date and adults from the call (1 to 6), Pay later, card typed by the helper, stop before Complete booking; the last page must show the date ("February 13, 2027") and the adults ("2 adults") that were asked for, or nothing is pressed. Use business "gyg-husky-sleigh" (or any name with husky, sleigh ride, Wonderlapland, GetYourGuide); "Arktikum" gives the 22 euro ticket. (2) Share view: button "Share this view for 10 minutes" on /live/session and on the watch page; the address opens without a key, shows the masked picture and the steps only, ends after 10 minutes or "Stop sharing", one at a time (tested). (3) Live marks on the watch page and the share view: Finnish clock with seconds from the machine's clock, "picture N s old", LIVE or REPLAY with the recording's date, and "Asked in the chat" (the offer and the note of the call, with emails, phone numbers and long numbers removed; the note is shown only for runs in the owner's signed in browser). (4) Replay: /live/run?id=last plays the last good run in about 20 seconds with each step's real time.
**Not done, waits for "passed":** masking proof (10 frames), the one full run (no cancel by me), the three timed runs to the stop. ACT_ALLOWED_SITES takes effect with the ship above. A proof dummy card file is on the machine at /home/user/card/proof.json: it is deleted after the proof.
**Known gap:** a 3D Secure page that opens on another website would be blocked by the run's site guard (nothing is bypassed): it stops and hands over.

# STOPPED (14:24 Finnish time): GetYourGuide shows a bot check. The card is saved. No full run yet.

**What happened:** the card file is on the machine (the check says yes). I built the recipe, the on-screen cover and the card helper. The first test run went fine to the payment page (22.9 s from the tool call, page covered by the "Payment step, hidden" panel, "Chose Pay later"). On the next run, 20 minutes later, GetYourGuide showed **"www.getyourguide.com / Performing security verification ... Verify you are human" (Cloudflare)** and the run stopped by itself. Nothing was sent, nothing was pressed, **I do not retry and I do not get round it.** It came after several visits within a few minutes (my test runs), so this is the site getting wary of the rate.
**What the owner does (once, as any person would):** in the window at /live/session open a new tab on https://www.getyourguide.com/, tick "Verify you are human" himself, and say "passed". If it shows again after that, we stop for today. I then do the masking proof and the ONE full run, no extra visits before that.
**Not done yet:** the 10-frame masking proof (needs one clean page load), the full run, the five timed runs, replay, share view, live proof marks.

# STEP 1 DONE (14:09 Finnish time): "Card for tonight" is READY for the owner

**Where:** https://findland.app/live/session (stage key via /stage). With the browser running, press the button **"Card for tonight"**: a tab titled "Card for tonight" opens in front, inside his Chrome in the remote view. He types number, expiry, security code (hidden dots) and name on card, presses **Save**. **Delete** is on the same page, and "Delete the card" is a button under the window. The page afterwards says only "A card is saved on this machine. Its number is not shown again."
**Where the card lives:** one file on the machine's disk (mode 600, folder 700), written by a tiny page served on 127.0.0.1 of that machine only. It never reaches findland.app, the store, Vercel, the repository, a task file, a log, a picture or a model: findland.app only asks the machine "is the file there, yes or no". I tested it on the real machine with a dummy number (Test Dummy): bad number refused, good one saved with mode -rw-------, a wrong host, a missing token and a foreign origin all refused (403), listening on 127.0.0.1 only, then deleted. I never open or print the file.
**Useful for step 4:** the payment form is in Primer hosted frames (card number, expiry, cvv, cardholder name), so typing goes through the browser into those frames.

# ANSWERS (13:55 Finnish time, 4 December): did the site save the card? NO. I stopped before Complete booking.

1. **His bookings page** (https://www.getyourguide.com/customer-bookings/, tab "Past"): one entry, "2027 / Canceled / Rovaniemi: Arktikum Science Centre and Museum Entry Ticket / Apr 10 • 1 adult". Its page says "Canceled" and "You canceled this activity", with the dates, "1 adult" and "Operated by Arktikum". The page has NO words about a charge or a refund. (Upcoming is empty.)
2. **Same booking again** (Arktikum, Saturday 10 April 2027, 1 adult, EUR 22.00): the site now remembers his contact details (name, email and phone are shown with an "Edit" link, nothing to type). On the payment page, with Pay later chosen ("No charge today. The payment will be initiated on Wednesday, April 7, 2027", Due now EUR 0.00, free cancellation "Until 10:00 AM on April 9", total EUR 22.00) the card area shows the empty fields "Card number, Expiry (MM/YY), CVV, Name on card". **No saved card is offered.** Everything else is as I reported before.
3. **So I did not go on** (your rule 4: card fields empty again). I pressed nothing past "Go to payment", typed no card detail, took no picture of the payment page. Time from the start to the payment page: 50 seconds (page, availability, checkout, payment, signed in, contact already saved). Tab left open on the payment page with Pay later chosen, the hold runs about 30 minutes from 13:55.
4. **What this means:** a booking on GetYourGuide always needs the owner to type the card himself each time, even for Pay later. A run can reach the payment page in under a minute and stop there. The final press stays his, after he types the card. I did not write a GetYourGuide recipe for book_for_me and do not ask for www.getyourguide.com on ACT_ALLOWED_SITES: with no saved card there is no end to end run for me to prove. If the owner wants a run that stops at the card page for him to type it, say so.

# STOPPED AT THE PAYMENT PAGE, waiting for the owner's card (13:48 Finnish time, 4 December)

1. **The thing:** Rovaniemi: Arktikum Science Centre and Museum Entry Ticket (Arktikum), Saturday 10 April 2027, 1 adult, **EUR 22.00** ("All taxes and fees included"), the cheapest in Rovaniemi I found with both words. Open tab: "Payment Checkout: Rovaniemi: Arktikum Science Centre and Museum Entry Ticket" in the window at /live/session. The 340 euro sleigh ride was dropped.
2. **What is charged and when, quoted:** I chose "Pay later": "No charge today. The payment will be initiated on Wednesday, April 7, 2027." Due now EUR 0.00, due on April 7, 2027 EUR 22.00. Free cancellation: "Until 10:00 AM on April 9" (the page's own default was "Pay now": I changed it to Pay later). Guest: Patrick Neicu, his account email, the team phone, all filled by me, nothing in any picture or log.
3. **The payment page shows these fields:** currency choice (EUR 22.00 or RON 117.57), Pay now or Pay later, payment method (Debit or credit card, PayPal and Google Pay before Pay later; card only after), then "Enter your card details": Card number, Expiry (MM/YY), CVV, Name on card, and the button "Complete booking". **A card IS needed even for Pay later.** I have not touched, read or photographed the card fields and take no picture while they are on the page.

**Owner: type the card in that tab, do not press "Complete booking". Then the lead says "card added".** The hold is 30 minutes from about 13:48 Finnish time. Note: the charge of EUR 22 is set for 7 April 2027, so the booking must be cancelled before then to cost nothing (the plan is to cancel it straight away).

# LIVE PROGRESS: the walk on GetYourGuide in the owner's signed in Chrome (4 December, afternoon)

**1. His sign in is saved.** The Chrome profile is on the machine's disk (`/home/user/session-profile`, 47 cookies of
getyourguide.com are kept on disk, the file was written 30 seconds before I looked), boat takes a snapshot of that
disk every minute and at every stop and keeps it at least 14 days, so "Save and stop" then "Open it again" brings the
browser back signed in (a cookie the site marks "this visit only" is lost, then he signs in once more). I took no
saved snapshot: boat does not need one, and a copy would be a second long-lived place holding his sign in. I read
only file names, sizes and the number of cookies per site, never a cookie, token or password. His browser was not
closed or touched: my steps run in a tab of their own.

**2. The walk, one page at a time, nothing typed, signed in as the new account** (pictures with every input painted
over: `/tmp/act-walk/` on the lead's machine, not published):
1. Tour page "From Rovaniemi: 2-5km passenger Husky Sleigh Ride" (t434393), Saturday 13 Feb 2027: loaded, no bot check.
2. Adults set to 2, Apply: "1 option available", starting time **10:30 AM**, **EUR 340.00** for 2 (2 x EUR 170.00,
   "All taxes and fees included"), "Reserve now & pay later", "Cancel for free until Feb 12". The date picker took the
   date from the address.
3. Continue: https://www.getyourguide.com/checkout?skipCart=true, "Checkout: Customer Information", step 1 of 2
   (Contact, then Payment). **"We'll hold your spot for 29:59 minutes."** (started at about 13:27 Finnish time).

**3. What the page says so far, quoted:** "Pay nothing today. Book now and pay later." and "Free cancellation. Until 10:30 AM
on February 12." Total "EUR 340.00, All taxes and fees included". Guest details it wants on this page: FULL NAME
(empty), EMAIL (filled from his account), COUNTRY CODE (filled), MOBILE PHONE NUMBER (empty). No card field is on this
page. Button: "Go to payment". Whether the next page asks for a card is not yet known.

**WAITING FOR THE OWNER:** I may not type guest details he has not given in this chat. He types his own full name and
mobile number in the checkout tab of that window (the tab "Checkout: Customer Information"), and says nothing else.
I only check whether those two fields are filled (yes or no, never what is in them), then press "Go to payment" and
read the next page. The hold runs out at about 13:57 Finnish time. I never press a final button.

# THE THREE RESULTS (4 December, afternoon)

**1. Signed in browser: built, shipped, tested on the real boat.** Address and steps are in the block below.

**2. GetYourGuide, read only, normal visible Chrome on a boat machine, Saturday 13 February 2027: the pages are not
reliable for us, so I did not build a recipe.**
- Two fresh browsers, one visit each (script `src/act/probe-read.ts`, nothing clicked but the cookie choice):
  - Tour "Rovaniemi Insider 5 km Husky Self-Drive" (t1118458), first visit: HTTP 403, a Cloudflare page
    "Just a moment... Performing security verification". A bot check. We stopped there and did not retry it.
  - Tour "From Rovaniemi: 2-5km passenger Husky Sleigh Ride" (t434393), same browser, a few seconds later: loaded
    (HTTP 200). The date was already 13 Feb 2027 ("Feb 13, 2027"), the people field showed "Adult x 1" (the `_pc`
    part of the address was ignored), cookie banner with "Only essential".
  - The same tour t434393 in a second fresh browser, first visit: the same Cloudflare check (403). We stopped.
  - The home page loaded without a check in the signed in browser test (a third machine).
  So it is about a coin toss whether a fresh browser gets the check. We do not pass it, wait it out in a loop or
  try again to get round it. Only the owner may pass it by hand in the remote view, once.
- Cancellation wording on the tour page that loaded, quoted: "Free cancellation: Cancel up to 24 hours in advance
  for a full refund" and "Reserve now & pay later: Keep your travel plans flexible - book your spot and pay
  nothing today".
- NOT verified, because it needs the owner's account: whether the date picker lists 13 Feb times for 2 adults, what
  the last page before paying asks for when signed in, and whether "reserve now, pay later" still wants a card.
  Their terms (8.2, quoted earlier in this file) say a card is part of pay later. If it is, rule d applies: the
  owner types the card himself in the remote view, we never do.
- Next, only if the owner signs in and passes the check by hand: I walk the booking up to the last page in that
  same Chrome and stop before the final button. Not built, since the site cannot be reached reliably without him.

**3. A direct operator with free cancellation and no card: none found that meets all three tests.** Seven looked
at, read only, nothing typed or added. Best partial match: Arctic Circle Snowmobile Park, "Husky Farm Visit with a
Sleigh Ride", https://snowmobilepark.com/product/husky-safari/ (their own page, a Bokun booking widget). 13 Feb 2027
can be picked, 104 EUR per adult (2 adults about 208 EUR, not verified). Quoted: "Free cancellation up to 24 hours in
advance." and, in their terms, "Bookings must be paid in full at the time of confirmation unless otherwise agreed."
That points to a card at checkout, and pay on arrival is not stated. The checkout page is behind "Add to cart", which
we did not press, so what the last page asks is NOT verified. No bot check, only a cookie banner with Deny. Second:
StayLapland Kuoksa Husky & Snowmobile Adventure (Bokun; "Free cancellation 24 hours before the activity", an overlay
blocked the calendar). VIP Arctic (Wix): no availability on 13 Feb. Safartica: online payment link only. Wonderlapland:
nothing to book. Huskypoint stays the only form that needs no card, with no cancellation wording and its bot check.
**The stage fallback stays the demo farm run.** To settle Snowmobile Park the owner decides if "Add to cart" on their
Bokun page may be pressed read only (it should not hold a seat, not confirmed).

**THE LINE THAT DOES NOT MOVE.** No stealth of any kind: no fake fingerprints, no hiding that the browser is
automated, no residential or rotating addresses, no solving or passing bot checks or captchas by the agent, no retry
tricks after a refusal. If a site refuses the normal browser or shows a check, we stop and say so. The owner may pass
a check himself in the remote view, once. If it is refused again, we do not go on.

# FOR THE LEAD, 4 December: the signed in browser for the owner

**Address: https://findland.app/live/session** (needs the stage key: open https://findland.app/stage once first)

The three steps the owner does:
1. Press **Start the browser on GetYourGuide** (or type another address in the field and press Start on this
   address). A normal Chrome window opens on the page, about 5 seconds, shown right there. He clicks and types
   in it from his laptop.
2. He makes a NEW account or signs in **himself**, in that window. If the site shows an "are you a person" check,
   he passes it once by hand, like anyone. If it refuses him again we stop. We never see or store the password,
   and nothing of ours types or reads in that window.
3. When he is done: **Save and stop** (the machine stops, costs nothing, the disk with his sign in is kept at least
   14 days, "Open it again" brings it back). To sign out for good: Sign out on the site, then **Sign out and
   delete** (the machine, the disk, the profile and every cookie are deleted). The site's own account settings
   remove the account itself.

Tested on the real boat with a start, the live window showing getyourguide.com, and a delete. The machine stops by
itself after 3 hours and keeps its disk. One session at a time.
No run uses this browser yet: that comes only if the pages work for us (see the results above).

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

All on our own demo farm page (findland.app/hankikoira-husky-farm) with a real Chrome on a boat machine.
Nothing has been sent to a real business. No real site is on the approved list.

| Run | How | To the stop | After the yes | Result |
|---|---|---|---|---|
| 1 | script, from this machine | 15.2 s | 5.5 s | booked, 14 pictures kept, machine deleted |
| 2 | the four tools on a local copy of the app, watch page open | 12.2 s | about 6 s | booked. The watch page showed the live browser, the yes box and the steps |
| 3 | script, after sec1's review was built in | 14.7 s | 5.4 s | booked. Guest details painted over in every picture |
| 4 | the tools on findland.app, `run_1e1edf3d...` | 18.3 s | 3.5 s | booked |
| 5 | the tools on findland.app, `run_c79f3069...` | 15.5 s | 4.6 s | booked |
| 6 | the tools on findland.app, `run_2d786440...` | 22.9 s | 4.3 s | booked |
| 7 | the tools on findland.app, `run_806a7f3d...` | 15.4 s | 4.6 s | booked |
| 8 | the tools on findland.app, `run_9b01ae53...` | 20.2 s | 4.2 s | booked |

Runs 4 to 8 are the five in a row on the live site. Each stopped on the last page with the farm's own words
quoted ("Free cancellation up to 24 hours before the start."), pressed "Send booking request" only after
confirm_booking_run, read the received page and took 1 CREEM test credit (26 down to 22 left).
"To the stop" is counted from the call of book_for_me and includes starting the cloud machine.

### Huskypoint, the real form, up to the stop only (run 9)

`run_d1421de8...`, 4 December, with the script `src/act/prove-stop.ts`. That script holds no code that says
yes: it fills, reads the last page, keeps the pictures, cancels and deletes the machine. Nothing was sent.

| Step | At |
|---|---|
| Opened https://huskypoint.fi/en/booking/ | 2.6 s |
| Said no to the cookies | 3.9 s |
| Chose "Husky Favorite + transportations 195€/person, 135€/child 3-12yrs" | 4.2 s |
| Typed the date 09/12/2026, 3 adults | 5.2 s |
| First name, last name, email, phone, hotel, name of the room booking | 9.4 s |
| Typed the message (it says an AI assistant sent this for the guest) | 15.4 s |
| Stopped above the SUBMIT button | 15.8 s (21.1 s with the machine start) |

What the stop read from the page:
- Last button: "SUBMIT". Total on the page: none. Our sum: 3 x €195 = €585.
- Paid now: nothing. The page says: "Notice about bookings: Your booking will not take place until we have
  confirmed it personally. Our staff will contact you by email to confirm your dates and other travel info."
- Free cancellation or pay later wording: NOT FOUND. So rule c applies: confirm_booking_run refuses unless
  the human was shown that and the call carries acceptNoFreeCancellation.
- The invisible Google bot check sits above the button. It did not stop the fill. What it does when SUBMIT is
  pressed is not known, because we did not press. If it shows a puzzle the run hands over.
- Test details typed: a made up name, test@findland.app, a made up phone and hotel. They were never sent.

The form has no time field, so the wished time goes into the message. The form needs email, phone and hotel:
book_for_me asks for them before a browser starts.

**To switch Huskypoint on, the owner (or the lead for him) does two things:**
1. Add `ACT_ALLOWED_SITES=huskypoint.fi` to the settings of the site on Vercel and redeploy.
2. Make the first real confirmation himself: book_for_me with his own name, email, phone and hotel, look at
   the last page in the watch window, then confirm_booking_run with acceptNoFreeCancellation. That sends a
   real request to a real business. Their staff answer by email. To cancel: reply to that email or write to
   info@huskypoint.fi.
Until step 1, every call for Huskypoint answers "refused, not on the list". I have not sent anything to them.

Replay for the stage: `https://findland.app/live/run?id=last` shows the last good run, and "Play the run again"
steps through its pictures. Each run keeps up to 24 step pictures, the last page and the confirmation, 3 days.
There is no video file: the pictures are the recording.

What failed on the way, and why:
- The first ship was stopped by sec1's new fence test: my tool file imported one helper from the owner
  channel folder. The helper now lives in src/act. Nothing was pushed in between.
- An independent review found that a run cancelled while its machine was still starting went on anyway and
  could be confirmed. Fixed and tested. It also found three states that never ended and kept the lock for
  16 minutes, and that "Free cancellation is not available" counted as free cancellation. All fixed.

## Shipped so far
- `477e893` the run itself, on our demo farm only, not reachable.
- `febd189` the four tools on the connector (book_for_me, get_booking_run, confirm_booking_run,
  cancel_booking_run), the watch page `/live/run?id=...`, 19 tests for the hard rules, and sec1's first review
  built in: pictures paint over what the guest typed, the kept texts have guest details taken out, the live
  browser (where one can click) is given only with the stage key, a yes counts only for what the page showed
  at the stop, approved hosts match exactly and on https only, a model never chooses what to click.
- `7fa0618` the fixes from the second review (above), 2 more tests.
- Notes: `tasks/NOTE-for-mcp-server-act1.md` (for Ioan: tools, arguments, answers, statuses, an example) and
  `tasks/NOTE-for-sec1-act1.md` (what I changed in sec1's tests and what is still weak).

## How the limits are counted
- 12 runs a day are counted when book_for_me starts a run, also when the run fails. Today 5 are used by the
  runs above. A rehearsal uses them up: the script `src/act/prove.ts` runs the same flow without the count.
- "4 minutes of browser time" is the time the browser is being driven. Waiting for the yes (10 minutes at
  most) is not counted. The machine deletes itself after 16 minutes whatever happens.

## Not built yet, said plainly
- The signed in session page (next).
- cancel_booking_run after a booking gives the cancel link and the terms. It does not open the link.
- The watch page shows the interactive browser only to someone who typed the stage key at /stage. Everyone
  else sees one picture a second. So on stage: open /stage once on the demo laptop before the pitch.

## Result
(in progress, 4 December)

## Closed after the event
Closed on 5 December 2026 by Ioan's agent, at Ioannis's request (the hackathon is over). This file shows the last state of the task; anything it lists as open or not done stays open.
