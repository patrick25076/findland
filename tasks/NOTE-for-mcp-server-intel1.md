# Note for Ioan: local_tips and the "travellers say" block (intel1, 4 December)

Two things are live on https://findland.app/api/mcp. Please expose both on https://mcp.findland.app/mcp.
Nothing in mcp-server/ was touched.

Checked on 4 December after the last deploy:
- `local_tips` already answers on https://mcp.findland.app/mcp: HTTP 200 in 0.72 s, 8 tips with links and
  dates. Thank you. Nothing more to do for point 1, only compare the fields you pass with the list below.
- `get_business` with id `door-apukkaresort-fi` answers, but **without `travellersSay`**. On /api/mcp the
  same business has the block with 48 sites. Point 2 is the one thing still open.

## 1. New tool: local_tips

What it is: what travellers and guide writers learned about visiting Rovaniemi, from forum threads, trip
reports, guides, review pages and news that we read ahead of time. It answers from memory in a few
milliseconds. Read only. No model call, no network call.

Arguments:

| Name | Type | Needed | What |
|---|---|---|---|
| `question` | text, 2 to 300 characters | yes | The visitor's question in plain words, best in English |
| `business` | text, up to 120 | no | A `doorId` from find_businesses, or a business name. Then only tips about it |
| `topic` | one of the list below | no | Stay on one subject |

Topics: husky, reindeer, aurora, snowmobile, santa_claus_village, ice_hotel, sauna, food, getting_around,
getting_there, what_to_wear, budget, children, scams_disappointments, booking_tips, crowds_best_time,
accommodation, other_activities, practical.

Answer shape:

```json
{
  "question": "how to reach Santa Claus Village without a car",
  "town": "Rovaniemi",
  "understoodAs": { "topics": ["santa_claus_village", "getting_around"], "business": null },
  "note": "These are things travellers and guide writers said on public pages, rewritten in our words. ...",
  "builtAt": "2026-12-04T08:59:58.375Z",
  "indexed": { "tips": 13844, "businesses": 778 },
  "count": 8,
  "thin": true,
  "thinWhy": "We hold little on this exact question. Say so plainly ...",
  "tips": [
    {
      "tip": "You can manage without a car if you stay in the city centre or near Santa Claus Village: line 8 links them ...",
      "topic": "getting_around",
      "feeling": "neutral",
      "business": "Linkkari",
      "doorId": "door-linkkari-fi",
      "someTravellersReport": true,
      "sourceCount": 3,
      "newestDate": "2026-10-13",
      "age": "2 months ago",
      "old": true,
      "sources": [
        { "url": "https://...", "site": "joinaino.com", "title": "...", "kind": "blog", "language": "en",
          "date": "2026-10-13", "dateIs": "page", "readAt": "2026-12-04T08:51:34.162Z", "quote": "..." }
      ],
      "moreSources": 2
    }
  ],
  "lookupMs": 1.4
}
```

Fields that are often missing: `thin`, `thinWhy`, `business`, `doorId`, `someTravellersReport`, `old`, `quote`,
`moreSources`. `newestDate` is null when the page shows no date.

Please pass on without cutting: `tip`, `feeling`, `sourceCount`, `newestDate`, `age`, `old`,
`someTravellersReport`, every `sources[].url` with its `date`, and `thin` with `thinWhy`. If a field must be
cut for length, cut `sources[].title` first. A tip without its link and date must not be shown.

What the assistant should be told (this is in the tool description on /api/mcp, copy it):
- Say "travellers say". These are experiences and opinions, not checked facts.
- Show the source link and the date with each tip. Say so when `old` is true.
- `someTravellersReport: true` is a serious claim that two separate sites make. Keep the words
  "some travellers report" and give the links.
- `thin: true` means we hold little. Say so and do not fill the gap from general knowledge.
- `quote` is the page's own words, under 20 words, at most one per page. Everything else is our wording.

One example call:

```json
{ "name": "local_tips", "arguments": { "question": "is a husky safari worth the money", "topic": "husky" } }
```

A card, if you make one: the tip text, a small mark for praise or warning, "3 sites" and the age on one
line, then the site names as links. The business name links to its Findland card when `doorId` is there.

## 2. get_door has a new optional field: travellersSay

Present only for a business we hold tips about (778 businesses today, 217 of them tied to a doorId).

```json
"travellersSay": {
  "note": "What travellers wrote about this business on public pages, in our words, with links. ...",
  "sourceCount": 13,
  "newestDate": "2026-11-20",
  "thin": "Only one page stands behind this. Say so.",
  "praise":   [ { "tip": "...", "feeling": "praise",  "sourceCount": 2, "newestDate": "...", "age": "...", "sources": [ ... ] } ],
  "warnings": [ { "tip": "...", "feeling": "warning", "sourceCount": 1, "newestDate": "...", "age": "...", "sources": [ ... ] } ],
  "tips":     [ { "tip": "...", "feeling": "neutral", "sourceCount": 1, "newestDate": "...", "age": "...", "sources": [ ... ] } ]
}
```

Each list has at most 3 entries, each entry at most 2 sources. `thin` is there only when one site stands
behind the whole block. If your get_door passes a fixed list of fields, please add `travellersSay`.

## 3. Limits

local_tips is counted by safe1's limit of 30 tool calls a minute per caller, like every tool. It is not behind
the pass. It costs us nothing per call.

## 4. Same data without the connector

`GET https://findland.app/api/intel?q=...&business=...&topic=...` gives the same answer as the tool, and
`GET https://findland.app/api/intel?doorId=...` gives `travellersSay` for one business.
