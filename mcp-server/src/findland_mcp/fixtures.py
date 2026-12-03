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
    """The FindLand app's five tools, in memory. `fail_next` makes the next call fail as given (tests)."""

    def __init__(self, businesses: list[dict[str, Any]] | None = None, *, mode: Literal["live", "fixture"] = "fixture") -> None:
        self.businesses = {d["doorId"]: d for d in (businesses if businesses is not None else BUSINESSES)}
        self.bookings: dict[str, dict[str, Any]] = {}
        self.calls: list[tuple[str, dict[str, Any], bool]] = []
        self.fail_next: Failed | None = None
        self._mode = mode

    @property
    def mode(self) -> Literal["live", "fixture"]:
        return self._mode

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
