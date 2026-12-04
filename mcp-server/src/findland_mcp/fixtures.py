"""Sample businesses and a fake of the FindLand app's MCP, for tests, the preview and `FINDLAND_FIXTURE=1`.

Every address here is on the reserved `.example` domain, so any answer built from it says `Mode: fixture`.
The fake answers in the FindLand app's own shapes (findland `src/app/api/mcp/tools.ts`; it calls a business a door: `doorId`, `get_door`),
and moves a booking one status further on each `get_booking`, so the booking card's dots can be seen rising.
"""

import copy
import hashlib
import json
from collections.abc import Mapping
from typing import Any, Final, Literal

from findland_mcp.rank import helsinki_time, normalise, outside_hours, over_party
from findland_mcp.upstream import Failed, Outcome, Reply

READ: Final = "2026-12-03T08:00:00.000Z"


def _facts(site: str, rows: list[tuple[str, str, str]]) -> list[dict[str, str]]:
    return [{"about": a, "value": v, "source": f"https://{site}{p}", "readAt": READ} for a, v, p in rows]


BUSINESSES: Final[list[dict[str, Any]]] = [
    {
        "doorId": "door-northwind-huskies",
        "name": "Northwind Husky Farm",
        "town": "Rovaniemi",
        "website": "https://northwind-huskies.example",
        "offers": [
            {"name": "Husky safari, 2 hours", "price": "€145 per adult"},
            {"name": "Kennel visit with puppies", "price": "€45 per adult"},
        ],
        "hours": "Daily 9:00 to 17:00, December to March",
        "phone": "+358 40 000 0000",
        "email": "bookings@northwind-huskies.example",
        "takesBookingsBy": "phone",
        "limits": {"maxPartySize": 6, "days": ["mon", "tue", "wed", "thu", "fri", "sat"], "fromHour": 9, "toHour": 17},
        "facts": _facts(
            "northwind-huskies.example",
            [
                ("offer", "Husky safari, 2 hours, €145 per adult", "/safaris"),
                ("offer", "Kennel visit with puppies, €45 per adult", "/safaris"),
                ("hours", "Daily 9:00 to 17:00, December to March", "/contact"),
                ("phone", "+358 40 000 0000", "/contact"),
                ("email", "bookings@northwind-huskies.example", "/contact"),
                ("bookingMethod", "Call us to book your safari", "/safaris"),
            ],
        ),
        "_claimed": True,
    },
    {
        "doorId": "door-revontuli-sauna",
        "name": "Revontuli Sauna",
        "town": "Rovaniemi",
        "website": "https://revontuli-sauna.example",
        "offers": [{"name": "Riverside smoke sauna, 2 hours", "price": "€40 per person"}],
        "hours": "Wed to Sun 14:00 to 22:00",
        "phone": "+358 40 000 0001",
        "takesBookingsBy": "email",
        "limits": {"maxPartySize": 4, "days": ["wed", "thu", "fri", "sat", "sun"], "fromHour": 14, "toHour": 22},
        "facts": _facts(
            "revontuli-sauna.example",
            [
                ("offer", "Riverside smoke sauna, 2 hours, €40 per person", "/sauna"),
                ("area", "On the Ounasjoki river bank, 4 km from the centre", "/find-us"),
                ("hours", "Wed to Sun 14:00 to 22:00", "/find-us"),
            ],
        ),
        "_claimed": True,
        "answerRate": 0.9,
    },
    {
        "doorId": "door-aurora-sleds",
        "name": "Aurora Sleds",
        "town": "Rovaniemi",
        "website": "https://aurora-sleds.example",
        "bookUrl": "https://aurora-sleds.example/book",
        "bookingEngine": "FareHarbor",
        "offers": [{"name": "Husky sled ride, 1 hour", "price": "€95 per adult"}],
        "hours": "Mon to Fri 10:00 to 16:00",
        "phone": "+358 40 000 0002",
        "takesBookingsBy": "phone",
        "limits": {"maxPartySize": 8, "days": ["mon", "tue", "wed", "thu", "fri"], "fromHour": 10, "toHour": 16},
        "facts": _facts("aurora-sleds.example", [("offer", "Husky sled ride, 1 hour, €95 per adult", "/rides")]),
        "reachBy": "call",
        "_claimed": False,
    },
    {
        "doorId": "door-kaamos-putki",
        "name": "Kaamos Putki",
        "town": "Helsinki",
        "website": "https://kaamosputki.example",
        "offers": [{"name": "Leaking pipe repair"}, {"name": "Drain cleaning"}],
        "hours": "Mon to Fri 7:00 to 17:00",
        "phone": "+358 40 000 0003",
        "email": "tilaukset@kaamosputki.example",
        "takesBookingsBy": "phone",
        "limits": {"maxPartySize": 1, "days": ["mon", "tue", "wed", "thu", "fri"], "fromHour": 7, "toHour": 17},
        "facts": _facts(
            "kaamosputki.example",
            [
                ("offer", "Leaks, pipes and drains", "/palvelut"),
                ("area", "Kallio, Vallila and Alppila", "/alue"),
                ("hours", "Weekdays 7 to 17", "/yhteystiedot"),
                ("phone", "+358 40 000 0003", "/yhteystiedot"),
            ],
        ),
        "_claimed": True,
        "_counter": "2026-12-04T11:00",  # the owner offers another time
        "medianAnswerMinutes": 4,
        "answerRate": 0.95,
    },
    {
        "doorId": "door-lumi-lvi",
        "name": "Lumi LVI",
        "town": "Helsinki",
        "website": "https://lumilvi.example",
        "offers": [{"name": "Pipe and leak repair"}],
        "takesBookingsBy": "email",
        "limits": {"maxPartySize": 1, "days": ["mon", "tue", "wed", "thu", "fri", "sat"], "fromHour": 10, "toHour": 18},
        "facts": _facts("lumilvi.example", [("offer", "Pipe and leak repair, same week", "/")]),
        "_claimed": True,
        "_full": True,  # every request is refused: the slot is full
        "answerRate": 0.6,
    },
    {
        "doorId": "door-pohjolan-lampo",
        "name": "Pohjois-Pohjanmaan Lämpö- ja Vesijohtoasennus Oy",
        "town": "Helsinki",
        "website": "https://pohjolanlampo.example",
        "offers": [{"name": "Heating and plumbing installation"}],
        "takesBookingsBy": "phone",
        "facts": _facts("pohjolanlampo.example", [("offer", "Heating and water pipe installation, leaks fixed the same day", "/palvelut")]),
        "_claimed": False,
    },
]


def listing(d: Mapping[str, Any], *, party: int | None = None, when: str | None = None) -> dict[str, Any]:
    """A business as the FindLand app's find_businesses and get_door show it, with canBook and whyNot."""
    view = {k: copy.deepcopy(v) for k, v in d.items() if not k.startswith("_")}
    why: str | None = None
    if not d.get("_claimed") and d.get("reachBy") not in ("form", "whatsapp", "call"):
        why = "No phone, email, form or booking link found for this business yet."
    else:
        lim = d.get("limits")
        why = over_party(lim, party) or (outside_hours(lim, helsinki_time(when)) if when else None)
    view["canBook"] = why is None
    if why:
        view["whyNot"] = why
    return view


ORDER: Final = ("sent_to_owner", "confirmed", "in_window", "charged")


class FakeUpstream:
    """The FindLand app's tools, in memory. `fail_next` makes the next call fail as given (tests)."""

    def __init__(self, businesses: list[dict[str, Any]] | None = None, *, mode: Literal["live", "fixture"] = "fixture") -> None:
        self.businesses = {d["doorId"]: d for d in (businesses if businesses is not None else BUSINESSES)}
        self.bookings: dict[str, dict[str, Any]] = {}
        self.calls: list[tuple[str, dict[str, Any], bool]] = []
        self.fail_next: Failed | None = None
        self._mode = mode

    @property
    def mode(self) -> Literal["live", "fixture"]:
        return self._mode

    async def list_tools(self) -> list[dict[str, Any]] | None:
        """The app's list as the fake knows it: a newer read-only tool, a newer write, the pass check, and get_door
        (which this server covers itself)."""
        return [
            {"name": "local_events", "title": "What's on", "description": "Events in town this week.", "annotations": {"readOnlyHint": True},
             "inputSchema": {"type": "object", "properties": {"days": {"type": "integer"}}}},
            {"name": "book_for_me", "title": "Book for me", "description": "A cloud browser books on the business's own page.",
             "annotations": {"readOnlyHint": False, "destructiveHint": False, "openWorldHint": True},
             "inputSchema": {"type": "object", "properties": {"business": {"type": "string"}, "pass": {"type": "string"}}}},
            {"name": "findland_pass", "title": "The Findland Pass", "annotations": {"readOnlyHint": True, "destructiveHint": False},
             "inputSchema": {"type": "object", "properties": {"pass": {"type": "string", "maxLength": 40}}}},
            {"name": "get_door", "annotations": {"readOnlyHint": True}},
        ]  # fmt: skip

    async def call(self, tool: str, args: Mapping[str, Any], *, write: bool) -> Outcome:
        self.calls.append((tool, dict(args), write))
        if self.fail_next is not None:
            failed, self.fail_next = self.fail_next, None
            return failed
        data = self._answer(tool, dict(args))
        return Reply(data=data, is_error="error" in data, text=json.dumps(data))

    def _answer(self, tool: str, a: dict[str, Any]) -> dict[str, Any]:
        if tool == "find_businesses":
            words = [w for w in normalise(f"{a.get('query', '')}").split() if len(w) > 2]
            town = normalise(str(a.get("town") or ""))
            found = []
            for d in self.businesses.values():
                hay = normalise(" ".join([d["name"], d["town"], *[o["name"] for o in d["offers"]], *[f["value"] for f in d["facts"]]]))
                if town and normalise(d["town"]) != town:
                    continue
                if any(w in hay for w in words):
                    found.append(listing(d, party=a.get("partySize"), when=a.get("when")))
            return {"count": len(found[:5]), "businesses": found[:5]}
        if tool == "get_door":
            one = self.businesses.get(str(a.get("doorId")))
            return listing(one) if one else {"error": f"No door with id {a.get('doorId')}. Use find_businesses first."}
        if tool == "request_booking":
            d = self.businesses.get(str(a.get("doorId")))  # type: ignore[assignment]
            key = a.get("idempotencyKey") or json.dumps(a, sort_keys=True)
            bid = "bk-" + hashlib.sha256(str(key).encode()).hexdigest()[:8]
            if bid in self.bookings:
                return self._view(self.bookings[bid])
            if d is None:
                return {"error": f"No door with id {a.get('doorId')}."}
            view = listing(d, party=a.get("partySize"), when=a.get("when"))
            status, reason = ("sent_to_owner", None) if view["canBook"] else ("refused", view.get("whyNot"))
            if status == "sent_to_owner" and d.get("_full"):
                status, reason = "refused", "That time is already full."
            req = {k: a[k] for k in ("doorId", "what", "when", "partySize", "guestName") if k in a}
            self.bookings[bid] = {"bookingId": bid, "doorId": d["doorId"], "status": status, "request": req, "reason": reason}
            if d.get("reachBy"):  # the newer shape: how it reached them, and nothing charged without an owner
                self.bookings[bid].update({"channel": d["reachBy"], "charged": False})
            return self._view(self.bookings[bid])
        if tool in ("get_booking", "cancel_booking"):
            bk = self.bookings.get(str(a.get("bookingId")))
            if bk is None:
                return {"error": f"No booking with id {a.get('bookingId')}."}
            if tool == "cancel_booking":
                bk["status"] = "cancelled"
            elif bk["status"] == "sent_to_owner" and self.businesses[bk["doorId"]].get("_counter"):
                bk["status"] = "counter_offer"
                bk["ownerAnswer"] = {"kind": "other_time", "otherTime": self.businesses[bk["doorId"]]["_counter"]}
            elif bk["status"] in (order := ORDER[:2] if self.businesses[bk["doorId"]].get("claimed") is False else ORDER)[:-1]:
                bk["status"] = order[order.index(bk["status"]) + 1]  # no owner, no wallet: a yes is the end
                if bk["status"] == "in_window":
                    bk["cancelUntil"] = "2026-12-04T09:10:00+02:00"
            return self._view(bk)
        if tool == "aurora_outlook":
            aurora: dict[str, Any] = json.loads(json.dumps(AURORA))
            return aurora
        if tool == "find_outdoor_places":
            return {**PLACES, "places": PLACES["places"][: int(a.get("limit") or 10)]}
        if tool == "plan_weekend":
            return {**PLAN, "people": a.get("people", 2)}
        if tool == "local_tips":
            return TIPS
        if tool == "local_conditions":
            return CONDITIONS
        if tool == "findland_pass":  # the app's shape (src/pay/gate.ts passStatus); it echoes the code it was given
            about = {"name": "Findland Pass", "price": "5 euros, one payment, valid 30 days", "url": "https://findland.app/pass"}
            code = str(a.get("pass") or "")
            if not code:
                return {"valid": False, "note": "No code given.", "pass": about}
            if code == "FL-SMPL-0001":
                return {"valid": True, "code": code, "validUntil": "2027-01-03T08:33:14.986Z", "note": "The pass is good.", "pass": about}
            return {"valid": False, "note": f'The code "{code[:20]}" is not known or has ended.', "pass": about}
        if tool == "local_events":
            return {"summary": f"3 events in the next {a.get('days', 7)} days.", "events": [{"name": "Arctic Lights Festival"}]}
        if tool == "get_there":
            return {**TRIP, "from": a.get("from", "London"), "date": a.get("date", "2026-12-10"), "people": a.get("people", 1)}
        return {"error": "Unknown tool."}

    @staticmethod
    def _view(bk: Mapping[str, Any]) -> dict[str, Any]:
        out = {k: v for k, v in bk.items() if v is not None}
        steps = {
            "sent_to_owner": "The owner has the request. Call get_booking again in about 10 seconds.",
            "confirmed": "Confirmed by the owner. Tell the guest.",
            "in_window": "Confirmed by the owner. The guest can still cancel for a short while with cancel_booking.",
            "charged": "Confirmed and final.",
            "cancelled": "Cancelled. Nothing more to do.",
            "refused": "Refused (see reason). Tell the guest and offer the business's own phone or email.",
            "counter_offer": "The owner proposed another time (ownerAnswer.otherTime). Ask the guest, then make a new request_booking.",
        }
        out["nextStep"] = steps.get(str(bk["status"]), "")
        return out


# The FindLand app's aurora_outlook and find_outdoor_places, in its own shapes, for the preview and the tests. The
# places are real public places from Lipas; the forecast numbers are a sample night.
LIPAS: Final = "Lipas, the national register of sports and outdoor facilities (University of Jyv\u00e4skyl\u00e4), https://www.lipas.fi"
_SPOTS: Final[list[dict[str, Any]]] = [
    {
        "name": "Paavalniemen lintutorni",
        "type": "bird or nature tower",
        "kmFromCentre": 5.4,
        "direction": "south-west of the centre",
        "lat": 66.4660162,
        "lng": 25.6415192,
    },
    {
        "name": "Olkkaj\u00e4rven laavu",
        "type": "lean-to shelter with a fireplace",
        "kmFromCentre": 18.1,
        "direction": "east of the centre",
        "lat": 66.5340474,
        "lng": 26.1294676,
    },
    {
        "name": "Vaattunkiv\u00e4\u00e4ra laavu",
        "type": "lean-to shelter with a fireplace",
        "kmFromCentre": 9.6,
        "direction": "north-east of the centre",
        "lat": 66.5726,
        "lng": 25.8886,
    },
]
AURORA: Final[dict[str, Any]] = {
    "place": "Rovaniemi",
    "lat": 66.5,
    "lng": 25.73,
    "summary": "Rovaniemi, tonight, Friday 4 December: clear from 02:00 to 05:00 and activity is high. Go north of the city lights.",
    "now": {
        "darkNow": False,
        "line": "NOAA's model for 11:06: 0 % chance of visible aurora over Rovaniemi right now; it is still daylight.",
        "nowcast": {"sourceUrl": "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json", "licence": "US government public data"},
    },
    "nights": [
        {
            "night": "2026-12-04",
            "label": "tonight, Friday 4 December",
            "chance": "very good",
            "numbers": {"kp": 3.7, "kpNeededOverhead": 1.5, "cloudPercent": 25, "moonLitPercent": 15},
            "bestHours": {"from": "02:00", "to": "05:00"},
            "darkness": {"darkFrom": "17:00", "darkTo": "08:00", "darkHours": 15},
            "advice": "Clear from 02:00 to 05:00 and activity is high. Go north of the city lights.",
            "cloud": {"sourceUrl": "https://opendata.fmi.fi/wfs", "licence": "CC BY 4.0"},
            "kpSource": {
                "sourceUrl": "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json",
                "licence": "US government public data",
            },
        },
        {
            "night": "2026-12-05",
            "label": "Saturday 5 December",
            "chance": "fair",
            "numbers": {"kp": 2.3, "kpNeededOverhead": 1.5, "cloudPercent": 60, "moonLitPercent": 8},
        },
        {
            "night": "2026-12-06",
            "label": "Sunday 6 December",
            "chance": "low",
            "numbers": {"kp": 1.3, "kpNeededOverhead": 1.5, "cloudPercent": 95, "moonLitPercent": 3},
        },
    ],
    "darkSpots": {
        "closest": {**_SPOTS[0], "map": "https://www.google.com/maps/search/?api=1&query=66.4660162,25.6415192"},
        "spots": [{**x, "map": f"https://www.google.com/maps/search/?api=1&query={x['lat']},{x['lng']}"} for x in _SPOTS[1:]],
        "source": LIPAS,
        "licence": "CC BY 4.0",
    },
    "tours": {"count": 140, "tours": [{"business": "Sample tours", "price": "99 euro per person"}]},
}
PLACES: Final[dict[str, Any]] = {
    "town": "Rovaniemi",
    "source": LIPAS,
    "licence": "CC BY 4.0",
    "total": len(_SPOTS),
    "places": [
        {
            "id": f"lipas-{i}",
            "name": x["name"],
            "type": x["type"],
            "kmFromCentre": round(float(x["kmFromCentre"])),
            "lat": x["lat"],
            "lng": x["lng"],
            "bookable": False,
        }
        for i, x in enumerate(_SPOTS)
    ],
    "note": "Public outdoor places, information only. They are not businesses and cannot be booked. For guided tours use find_businesses.",
}

# get_there in the app's shape: a sample trip from London, prices made up for the preview.
_KIWI: Final = {"source": "Kiwi.com flight search", "sourceUrl": "https://mcp.kiwi.com/", "readAt": "2026-12-04T09:06:30.454Z"}
TRIP: Final[dict[str, Any]] = {
    "to": "Rovaniemi",
    "flights": {
        "status": "ok",
        "options": [
            {
                "label": "cheapest",
                "priceTotalEur": 260,
                "pricePerPersonEur": 130,
                "out": {
                    "route": "LGW to RVN",
                    "departs": "2026-12-10 06:45",
                    "arrives": "2026-12-10 14:30",
                    "durationMinutes": 405,
                    "changes": 1,
                    "airlines": "Norwegian",
                    "flights": "D85512, D82522",
                },
                "bookingUrl": "https://www.kiwi.com/",
                **_KIWI,
            },
            {
                "label": "fastest",
                "priceTotalEur": 270,
                "pricePerPersonEur": 135,
                "out": {
                    "route": "LGW to RVN",
                    "departs": "2026-12-10 16:15",
                    "arrives": "2026-12-10 20:55",
                    "durationMinutes": 220,
                    "changes": 0,
                    "airlines": "easyJet",
                    "flights": "U28427",
                },
                "bookingUrl": "https://www.kiwi.com/",
                **_KIWI,
            },
        ],
    },
    "trains": {
        "note": "Trains are shown from Helsinki: from abroad, the usual way by rail is a flight to Helsinki and then the day train or the night train.",
        "there": {
            "status": "ok",
            "rides": [
                {
                    "train": "IC 23",
                    "kind": "day train",
                    "departs": "2026-12-10 08:20",
                    "arrives": "2026-12-10 16:46",
                    "durationMinutes": 506,
                    "changes": 0,
                },
                {
                    "train": "IC 25",
                    "kind": "day train",
                    "departs": "2026-12-10 12:20",
                    "arrives": "2026-12-10 20:23",
                    "durationMinutes": 483,
                    "changes": 0,
                },
                {
                    "train": "PYO 265",
                    "kind": "night train",
                    "departs": "2026-12-10 19:29",
                    "arrives": "2026-12-11 07:20",
                    "durationMinutes": 711,
                    "changes": 0,
                },
                {
                    "train": "PYO 273",
                    "kind": "night train",
                    "departs": "2026-12-10 23:13",
                    "arrives": "2026-12-11 10:59",
                    "durationMinutes": 706,
                    "changes": 0,
                },
            ],
            "bookingUrl": "https://www.vr.fi/en",
            "source": "Fintraffic / digitraffic.fi",
            "licence": "CC BY 4.0",
            "sourceUrl": "https://rata.digitraffic.fi/",
        },
    },
    "airportBus": {"name": "Airport Express bus", "priceAdultEur": 8, "priceSource": "https://www.airportbus.fi/"},
    "thin": ["Train prices are not checked."],
}

# plan_weekend, local_tips and local_conditions in the app's shapes; sample businesses and made-up prices.
_WX: Final = {"source": "MET Norway", "sourceUrl": "https://api.met.no/", "licence": "CC BY 4.0", "credit": "Weather data from MET Norway."}
PLAN: Final[dict[str, Any]] = {
    "notice": "A plan, not a booking. Findland booked nothing and contacted nobody.",
    "town": "Rovaniemi",
    "arrival": "2026-12-05T16:00",
    "departure": "2026-12-06T18:00",
    "budget": "mid",
    "days": [
        {
            "date": "2026-12-05",
            "weekday": "Saturday",
            "weather": {"line": "-8 to -3 C, feels like -14 C at the coldest, wind up to 4 m/s."},
            "daylight": {"sunUp": "3 h 27 min"},
            "lines": [
                {
                    "n": 1,
                    "when": "evening, start time not checked",
                    "type": "food",
                    "what": "Dinner by the river",
                    "with": "Sample restaurant",
                    "availability": {"status": "not checked"},
                    "bookingUrl": "https://northwind-huskies.example/food",
                },
                {
                    "n": 2,
                    "when": "20:00",
                    "type": "northern lights",
                    "what": "Northern lights tour by minibus",
                    "with": "Aurora Sleds",
                    "priceTotalEur": 238,
                    "availability": {"status": "free", "freeTimes": ["20:00"]},
                    "bookingUrl": "https://aurora-sleds.example/book",
                },
            ],
        },
        {
            "date": "2026-12-06",
            "weekday": "Sunday",
            "weather": {"line": "-11 to -6 C, feels like -17 C at the coldest."},
            "daylight": {"sunUp": "3 h 21 min"},
            "holiday": "Independence Day",
            "lines": [
                {
                    "n": 3,
                    "when": "10:00",
                    "type": "activity",
                    "what": "Husky safari, 2 hours",
                    "with": "Northwind Husky Farm",
                    "priceTotalEur": 290,
                    "availability": {"status": "full"},
                    "bookingUrl": "https://northwind-huskies.example/book",
                },
                {
                    "n": 4,
                    "when": "lunch",
                    "type": "food",
                    "what": "Reindeer stew in the old town",
                    "availability": {"status": "not checked"},
                },
            ],
        },
    ],
    "cost": {
        "activitiesForEverybodyEur": {"low": 450, "high": 528, "ofThePicksAsShown": 528},
        "how": "Only the paid activities in the plan.",
    },
    "credits": ["Sights and places to eat: Wikivoyage, CC BY-SA 4.0.", "Weather: MET Norway, CC BY 4.0."],
}
TIPS: Final[dict[str, Any]] = {
    "question": "is a husky safari worth the money",
    "town": "Rovaniemi",
    "count": 2,
    "tips": [
        {
            "tip": "Two hours on the sled is enough for most families; longer rides get cold for small children.",
            "topic": "husky",
            "feeling": "praise",
            "sourceCount": 3,
            "age": "2 months ago",
            "sources": [
                {"url": "https://travel-notes.example/husky", "site": "travel-notes.example"},
                {"url": "https://lapland-forum.example/t/1", "site": "lapland-forum.example"},
            ],
        },
        {
            "tip": "Book the morning ride: the light is gone by two in December.",
            "topic": "husky",
            "feeling": "warning",
            "sourceCount": 1,
            "age": "1 year ago",
            "sources": [{"url": "https://guide.example/rovaniemi", "site": "guide.example"}],
        },
    ],
}
CONDITIONS: Final[dict[str, Any]] = {
    "place": "Rovaniemi",
    "weather": _WX,
    "days": [
        {
            "date": "2026-12-04",
            "weekday": "Friday",
            "tempMinC": -11,
            "tempMaxC": -4,
            "daylight": {"sunrise": "10:24", "sunset": "13:49", "sunUp": "3 h 25 min"},
            "wear": "Base layer, warm mid layer, winter jacket, lined trousers, hat and mittens.",
            "hours": [{"sky": "clear"}, {"sky": "partly cloudy"}, {"sky": "cloudy"}],
        },
        {
            "date": "2026-12-05",
            "weekday": "Saturday",
            "tempMinC": -8,
            "tempMaxC": -3,
            "daylight": {"sunUp": "3 h 27 min"},
            "hours": [{"sky": "cloudy"}, {"sky": "light snow"}, {"sky": "light snow"}],
        },
        {
            "date": "2026-12-06",
            "weekday": "Sunday",
            "tempMinC": -11,
            "tempMaxC": -6,
            "daylight": {"sunUp": "3 h 21 min"},
            "holiday": "Independence Day",
            "hours": [{"sky": "clear"}],
        },
    ],
}
