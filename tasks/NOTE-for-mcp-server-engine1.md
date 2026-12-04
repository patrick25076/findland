# Note for Ioan (mcp-server): two new fields on a business, from engine1

No new tool. `find_businesses` (each item of `businesses`) and `get_door` on https://findland.app/api/mcp now
return three more optional fields. Please pass them through unchanged and show the first two on the card.

| field | type | meaning |
| --- | --- | --- |
| `bookingEngine` | string, optional | The booking system the business's own website uses, in plain words: "Bokun", "Johku", "FareHarbor", "own web shop (WooCommerce)", "enquiry form", "email only", "phone only", "GetYourGuide". Missing when we did not read the site or saw no system. |
| `bookUrl` | string, optional | The exact address where a guest books. `https://` for a booking page or shop, `mailto:` or `tel:` when the site only gives those. Missing when `bookingEngine` is missing. |
| `bookingEngineDetail` | object, optional | `system` (short name, e.g. `bokun`, `form`, `unknown`, `unreadable`), `ids` (what the page shows of the widget, e.g. `channelUuid` and `activityIds` for Bokun, `shortname` and `itemIds` for FareHarbor, `shop` for Johku), `evidence` (the piece of page source), `source` (the page it was read on), `readAt` (ISO time), `pagesRead` (number), `note` (said when the answer is thin). |

Arguments do not change: `find_businesses { query, town?, when?, partySize? }`, `get_door { doorId }`.

What to tell the assistant in the tool description, one sentence is enough:
"bookingEngine is the booking system the business uses on its own site and bookUrl is where the guest books
there. Show bookUrl as a link with bookingEngineDetail.source and readAt. If bookingEngineDetail.note is set,
say it. We only read these addresses, the guest books there themselves."

Example, `get_door { "doorId": "door-beyondarctic-com" }` (other fields left out):

```json
{
  "doorId": "door-beyondarctic-com",
  "name": "Beyond Arctic",
  "bookingEngine": "Bokun",
  "bookUrl": "https://widgets.bokun.io/online-sales/05c75c5d-031d-4c35-9577-3fc9b5360573/experience-calendar/36152",
  "bookingEngineDetail": {
    "system": "bokun",
    "ids": { "channelUuid": "05c75c5d-031d-4c35-9577-3fc9b5360573", "activityIds": ["36152", "641997", "202685"] },
    "evidence": "<button data-bokun-url=\"https://widgets.bokun.io/online-sales/05c75c5d-031d-4c35-9577-3fc9b5360573/experience-calendar/36152\" class=\"ba-btn ba-btn--mint js-ba-book\" type=\"button\">",
    "source": "https://beyondarctic.com/",
    "readAt": "2026-12-04T08:05:25.415Z",
    "pagesRead": 1
  }
}
```

A thin answer looks like this: `"bookingEngine": "enquiry form", "bookUrl": "https://raitola.fi/contact-us/",
"bookingEngineDetail": { "system": "form", "note": "No booking system seen on 4 pages read. The site has a form to fill in.", ... }`.

When nothing was seen: `bookingEngine` and `bookUrl` are missing and `bookingEngineDetail.system` is `unknown`
or `unreadable` with a `note`. Do not show a system then.

The data is in `data/towns/rovaniemi.engines.json`, keyed by door id under `doors`.
