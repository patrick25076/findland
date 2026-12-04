owner: Patrick's agent (rank2)
status: done
folders: src/recommend (eat.ts new), scripts/recommend, src/app/api/mcp/route.ts (the recommend tool description only), tasks/rank2.md, tasks/NOTE-for-mcp-server-rank2.md
on the demo path: the public connector (strangers ask where to eat)

## What
`recommend` also answers places to eat: dinner, lunch, cafe, restaurant, local food (reindeer, salmon), with children,
vegetarian or vegan, budget, near a named place or the centre. Same rules as for tours (see rank1.md). Code: src/recommend/eat.ts.
Tests: `pnpm dlx tsx --test src/recommend/*.test.ts`.

## Result

Shipped as fc5a93a (main, 4 December). Tests in src/recommend: 28 pass, 0 fail, including the test that fails if money can move a position (it now also reads `eat.ts`). `pnpm check` green inside the ship.
Field names are unchanged. Everything comes from files we hold: menus and hours per business, kn1 tags, Wikivoyage eat listings (the CC BY-SA 4.0 line is in `licence` and in `summary`), intel1 tips. Nothing is read live and no table is held.

### Live check: eight questions through https://mcp.findland.app/mcp (4 December, tool `recommend`)

Each answer took 350 to 670 ms. All eight returned best, cheaper (or "none") and different, each with 2 to 3 `whyThisForYou` lines with source and read time, a `tradeOff` and the licence line. `closeCall` was set for questions 1 and 7.

```

=== family with a 6 year old wanting local food (439 ms) thin=["What travellers sa close=true
  best: Turkinpippuri [quick food] 12 menu lines state prices from €12.90 to €30, the middle one €14.90. | Open Friday 2026-12-04 10:30 to 04:30, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - Its menu has local food: "51. Lapinrulla (poro, ananas, aurajuusto)" €15.90.
     - Open Friday 2026-12-04 10:30 to 04:30, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 6 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  cheaper: Roka [restaurant] 7 menu lines state prices from €14 to €16.50, the middle one €14. | Open Friday 2026-12-04 12:00 to 22:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - Its menu has local food: "Poro & Cole" and "Lohi sänkkäri" €14.
     - Open Friday 2026-12-04 12:00 to 22:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 8 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  different: Saigon Noodle Bar [restaurant] The Wikivoyage guide calls it mid-range (CC BY-SA 4.0). | Open Friday 2026-12-04 11:00 to 20:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - Open Friday 2026-12-04 11:00 to 20:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - The Wikivoyage guide says: "Small Vietnamese restaurant. Try their reindeer spring rolls." (CC BY-SA 4.0).
     - 3 facts with a source (0 menu lines, opening hours, a price), read 1 days ago.
  licence: true

=== vegetarian couple (485 ms) thin=["What travellers sa close=false
  best: Curry Masala [restaurant] No price stated in what we hold. | Open Friday 2026-12-04 12:00 to 21:30, from the business's own page.
     - Its menu has 1 vegetarian line, for example "Kasvisruoat".
     - Open Friday 2026-12-04 12:00 to 21:30, from the business's own page.
     - 5 facts with a source (12 menu lines, opening hours), read 1 days ago.
  cheaper: Roka [restaurant] 7 menu lines state prices from €14 to €16.50, the middle one €14. | Open Friday 2026-12-04 12:00 to 22:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - Its menu has 1 vegetarian line, for example "Kasvis sänkkäri" €14.
     - Open Friday 2026-12-04 12:00 to 22:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 8 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  different: Nili [restaurant] The Wikivoyage guide calls it splurge (CC BY-SA 4.0). | Open Friday 2026-12-04 16:00 to 23:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - Its menu has 1 vegetarian line, for example "Autumn harvest L,(G),(VEG)".
     - Open Friday 2026-12-04 16:00 to 23:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  licence: true

=== cheap lunch near the station (439 ms) thin=["What travellers sa close=false
  best: Torikeidas [quick food] 3 menu lines state prices from €3.60 to €5.50, the middle one €4. | Open Friday 2026-12-04 10:30 to 02:00 (two sources differ: we kept only the hours both give), from the business's own page and OpenStreetMap contributors 
     - 3 menu lines state prices from €3.60 to €5.50, the middle one €4.
     - About 0.4 km in a straight line from the railway station, around 8 minutes on foot.
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  cheaper: none
  different: Curry Masala [restaurant] No price stated in what we hold. | Open Friday 2026-12-04 12:00 to 21:30, from the business's own page.
     - Open Friday 2026-12-04 12:00 to 21:30, from the business's own page.
     - About 1.1 km in a straight line from the railway station, around 21 minutes on foot.
     - 5 facts with a source (12 menu lines, opening hours), read 1 days ago.
  licence: true

=== reindeer dinner for four (375 ms) thin=["What travellers sa close=false
  best: Kauppayhtiö / Pure Burger [restaurant] 8 menu lines state prices from €14 to €24, the middle one €16. | Open Friday 2026-12-04 11:00 to 22:00, from the business's own page.
     - Its menu has reindeer: "REINDEER BURGER" €21 and "REINDEER CHEESE BURGER" €20.
     - Open Friday 2026-12-04 11:00 to 22:00, from the business's own page.
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  cheaper: Roka [restaurant] 7 menu lines state prices from €14 to €16.50, the middle one €14. | Open Friday 2026-12-04 12:00 to 22:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - Its menu has reindeer: "Poro & Cole" and "Porosänkkäri" €14.90.
     - Open Friday 2026-12-04 12:00 to 22:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 8 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  different: Arktikum Café [cafe] No price stated in what we hold. | Hours not checked: we hold no opening hours for this place. Ask them for Friday 2026-12-04.
     - 2 facts with a source (0 menu lines), read 1 days ago.
     - Travellers praise 1 thing and warn about 1 thing, across 4 separate sites (newest 2026-09). Opinions, not checked facts: call local_tips with this business for what they say.
  licence: true

=== cafe on a cold afternoon (376 ms) thin=["What travellers sa close=false
  best: Cafe & Bar 21 [cafe] 3 menu lines state prices from €14.50 to €14.50, the middle one €14.50. | Open Friday 2026-12-04 08:00 to 23:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - It is a cafe.
     - Open Friday 2026-12-04 08:00 to 23:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  cheaper: Alvari [cafe] The Wikivoyage guide calls it budget (CC BY-SA 4.0). | Open Friday 2026-12-04 07:15 to 21:00, from Wikivoyage, the Rovaniemi guide.
     - It is a cafe.
     - Open Friday 2026-12-04 07:15 to 21:00, from Wikivoyage, the Rovaniemi guide.
     - 3 facts with a source (0 menu lines, opening hours, a price), read 1 days ago.
  different: Kauppayhtiö / Pure Burger [restaurant] 8 menu lines state prices from €14 to €24, the middle one €16. | Open Friday 2026-12-04 11:00 to 22:00, from the business's own page.
     - Open Friday 2026-12-04 11:00 to 22:00, from the business's own page.
     - 4 minutes on foot from the centre, and the cold is a worry.
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  licence: true

=== dinner late on a Sunday (357 ms) thin=["What travellers sa close=false
  best: Kauppayhtiö / Pure Burger [restaurant] 8 menu lines state prices from €14 to €24, the middle one €16. | Open Sunday 2026-12-06 11:00 to 22:00, from the business's own page.
     - Open Sunday 2026-12-06 11:00 to 22:00, from the business's own page.
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
     - Travellers praise 6 things and warn about 0 things, across 3 separate sites (newest 2026-01-27). Opinions, not checked facts: call local_tips with this business for what they say.
  cheaper: Torikeidas [quick food] 3 menu lines state prices from €3.60 to €5.50, the middle one €4. | Open Sunday 2026-12-06 11:00 to 22:00 (two sources differ: we kept only the hours both give), from the business's own page and OpenStreetMap contributo
     - Open Sunday 2026-12-06 11:00 to 22:00 (two sources differ: we kept only the hours both give), from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
     - Listed in the Wikivoyage Rovaniemi guide: "Grill. Perhaps the most famous kebabs in town. The favourite place for Mr. Lordi!" (CC BY-SA 4.0).
  different: Curry Masala [restaurant] No price stated in what we hold. | Open Sunday 2026-12-06 13:00 to 21:00, from the business's own page.
     - Open Sunday 2026-12-06 13:00 to 21:00, from the business's own page.
     - 5 facts with a source (12 menu lines, opening hours), read 1 days ago.
     - Travellers praise 1 thing and warn about 0 things, across 2 separate sites (newest 2026-08). Opinions, not checked facts: call local_tips with this business for what they say.
  licence: true

=== near Santa Claus Village (351 ms) thin=["What travellers sa close=true
  best: Nova Skyland Restaurant [restaurant] No price stated in what we hold. | Open Friday 2026-12-04 all day, from the business's own page.
     - About 0.2 km in a straight line from Santa Claus Village, around 4 minutes on foot.
     - 5 facts with a source (6 menu lines, opening hours), read 1 days ago.
     - Travellers praise 1 thing and warn about 0 things, across 1 separate site (newest 2026-09-21). Opinions, not checked facts: call local_tips with this business for what they say.
  cheaper: All About Salmon [restaurant] 10 menu lines state prices from €4 to €26, the middle one €4. | Open Friday 2026-12-04 12:00 to 17:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - About 0.1 km in a straight line from Santa Claus Village, around 1 minutes on foot.
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  different: Santa´s Pizza & Burger [quick food] No price stated in what we hold. | Open Friday 2026-12-04 11:00 to 19:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - About 0.2 km in a straight line from Santa Claus Village, around 4 minutes on foot.
     - 4 facts with a source (4 menu lines, opening hours), read 1 days ago.
  licence: true

=== special dinner for two (362 ms) thin=["What travellers sa close=false
  best: Nili [restaurant] The Wikivoyage guide calls it splurge (CC BY-SA 4.0). | Open Friday 2026-12-04 16:00 to 23:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - The Wikivoyage guide marks it as a splurge (CC BY-SA 4.0).
     - Open Friday 2026-12-04 16:00 to 23:00, from the business's own page and OpenStreetMap contributors (ODbL 1.0).
     - 7 facts with a source (12 menu lines, opening hours, a price), read 1 days ago.
  cheaper: Restaurant Himo [restaurant] The Wikivoyage guide calls it mid-range (CC BY-SA 4.0). | Open Friday 2026-12-04 11:00 to 22:00, from Wikivoyage, the Rovaniemi guide.
     - The Wikivoyage guide calls it mid-range (CC BY-SA 4.0).
     - Open Friday 2026-12-04 11:00 to 22:00, from Wikivoyage, the Rovaniemi guide.
     - 3 facts with a source (0 menu lines, opening hours, a price), read today.
  different: Sky Kitchen and View [restaurant] The Wikivoyage guide calls it splurge (CC BY-SA 4.0). | Open Friday 2026-12-04 18:00 to 22:00, from Wikivoyage, the Rovaniemi guide.
     - The Wikivoyage guide marks it as a splurge (CC BY-SA 4.0).
     - Open Friday 2026-12-04 18:00 to 22:00, from Wikivoyage, the Rovaniemi guide.
     - 3 facts with a source (0 menu lines, opening hours, a price), read today.
  licence: true
```

### What is thin (said in every answer under `thin`)

- Menus are held for 38 of 147 places, opening hours for about 100, traveller opinions for 34. A place with no menu cannot show a vegetarian or reindeer line: it scores low on that part and says so, it is not removed.
- Vegetarian: a "V" mark on a menu is shown with `confirmFirst` (we do not know what the code means there). Only lines with the words vegan, vegetarian, kasvis or VEG count as clear.
- Prices are a menu range (from the lines we read), the Wikivoyage price or its level. Some menus carry no prices: the pick says "No price stated".
- Weak picks seen: "family dinner" put Turkinpippuri (a late night grill, no children facts) first because its reindeer wrap matches local food. Curry Masala shows no price although we hold 12 menu lines (they carry no prices). Cafe & Bar 21 shows a price range that is a single dish. The summary repeats the price line when it is also the first why line.
- Distance is a straight line from the centre or the named place (station, Santa Claus Village, Arktikum, airport). Hours are read for the day asked (today, `traveller.dates.from`, or a weekday in the question).
- A place closed that day or not open at the meal asked is left out and listed under `skip`.
