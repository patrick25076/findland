"""The five tools assistants see, each turned into calls to the FindLand app's MCP, and every answer as one envelope.

Call path, in order, for every tool: unknown tool, arguments
parsed here (a bad one is INPUT_INVALID naming the field, never its value, and nothing is called), the handler
inside the handler deadline, the envelope, one log line. A read that fails says nothing was changed; a write
that may have reached the owner is OUTCOME_UNKNOWN, and its next step is safe because the same arguments carry
the same idempotency key (`request_key`).
"""

import asyncio
import hashlib
import json
import re
import time
import uuid
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Final, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from findland_mcp import rules
from findland_mcp.contracts import Code, Envelope, Kind, Mode, refusal
from findland_mcp.log import emit
from findland_mcp.rank import Ask, rank
from findland_mcp.receipts import Receipts
from findland_mcp.upstream import Failed, Reply, Upstream
from findland_mcp.views import booking_view, business_view, comparison_view, line, said, sample

ISO: Final = r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$"
ID: Final = r"^[A-Za-z0-9_.:-]{1,120}$"
MAX_FIELDS: Final = 5
SOURCES: Final = "Every fact has a source link and the time it was read: when you tell the user a fact, show its source link next to it."


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, str_strip_whitespace=True)


class FindArgs(Args):
    query: str = Field(
        min_length=1, max_length=200, description='What the guest needs, in plain words, e.g. "plumber leaking pipe" or "husky safari".'
    )
    town: str | None = Field(default=None, max_length=80, description="Town in Finland, e.g. Rovaniemi or Helsinki.")
    when: str | None = Field(
        default=None, pattern=ISO, description="When the guest wants it, as an ISO date-time in Finnish local time, e.g. 2026-12-04T09:00."
    )
    party_size: int | None = Field(default=None, ge=1, le=50, description="Number of people (1 for a home visit).")


class BusinessArgs(Args):
    id: str = Field(pattern=ID, description="The business id from find_businesses.")


class RequestArgs(Args):
    business_id: str = Field(pattern=ID, description="The business id from find_businesses.")
    what: str = Field(min_length=1, max_length=200, description="The service, in the business's own words from its offers.")
    when: str = Field(pattern=ISO, description="ISO date-time in Finnish local time, e.g. 2026-12-04T09:00.")
    party_size: int = Field(ge=1, le=50, description="Number of people (1 for a home visit).")
    guest_name: str = Field(min_length=1, max_length=80, description="The guest's name, asked from the user.")
    idempotency_key: str | None = Field(
        default=None,
        pattern=r"^[A-Za-z0-9_.:-]{8,120}$",
        description="Optional. The same key, or the same arguments without a key, never sends a second request.",
    )
    area: str | None = Field(default=None, max_length=80, description="Optional. Where the job is, for a home visit: a district or town.")


class OfferArgs(Args):
    id: str = Field(pattern=ID, description="The booking id whose status is counter_offer.")
    accept: bool = Field(description="true to take the owner's other time, false to turn it down. Ask the user first.")


class BookingArgs(Args):
    id: str = Field(pattern=ID, description="The booking id from request_booking.")


@dataclass(frozen=True)
class ToolDef:
    name: str
    title: str
    description: str
    args: type[Args]
    kind: Literal["read", "write"]
    card: Kind | None
    destructive: bool = False


TOOLS: Final[dict[str, ToolDef]] = {
    t.name: t
    for t in (
        ToolDef(
            "find_businesses",
            "Find local businesses in Finland",
            "Find local businesses in Finland that take bookings only by phone or email: plumbers, electricians, "
            "tours, saunas, small shops. Returns up to 5, best fit first: fits the time asked (Helsinki time) and the "
            "party size, then can be asked now, then how reliably the owner answers; ties are shuffled; places are "
            f"never sold. Each result says why it is placed where it is. {SOURCES} Use a result's id with "
            "get_business or request_booking.",
            FindArgs,
            "read",
            "comparison",
        ),
        ToolDef(
            "get_business",
            "Read one business",
            "All facts about one business from find_businesses, whether it can be asked for a booking now, and "
            f"times inside the owner's days and hours. {SOURCES}",
            BusinessArgs,
            "read",
            "business",
        ),
        ToolDef(
            "request_booking",
            "Ask the owner for a booking",
            "Ask the business owner for a booking. First confirm the service, the time, the party size and the "
            "guest's name with the user. The owner answers by phone or email within minutes, so this returns at "
            "once with a booking id and the status sent_to_owner, or a refusal with the reason and the next step. "
            "Then call get_booking every 10 seconds until the status is confirmed, in_window, charged, declined, "
            "counter_offer, cancelled or refused, and tell the user you are waiting for the owner. Sending the same "
            "arguments again never sends a second request.",
            RequestArgs,
            "write",
            "booking",
        ),
        ToolDef(
            "get_booking",
            "Check a booking",
            "The status of a booking and the owner's answer. After request_booking, call this every 10 seconds "
            "until the status is final, then tell the user. Follow next_step.",
            BookingArgs,
            "read",
            None,  # polled every 10 s: a card on each poll would stack; the request's card follows it itself
        ),
        ToolDef(
            "answer_offer",
            "Answer the owner's other time",
            "When a booking's status is counter_offer, the owner proposed another time. Ask the user, then call this "
            "with accept true to ask the owner for that time (a new request, same service, party and name), or "
            "false to turn it down. Then poll get_booking for the booking this returns.",
            OfferArgs,
            "write",
            "booking",
        ),
        ToolDef(
            "cancel_booking",
            "Cancel a booking",
            "Cancel a booking for the guest. Ask the user first. Works until the cancel window ends; after that, "
            "the guest contacts the business directly.",
            BookingArgs,
            "write",
            "booking",
            destructive=True,
        ),
    )
}


def bad_fields(e: ValidationError) -> str:
    """The fields at fault, by name only, never the values."""
    names: list[str] = []
    for err in e.errors(include_url=False, include_context=False, include_input=False):
        name = ".".join(str(p) for p in err["loc"])[:40] or "arguments"
        if name not in names:
            names.append(name)
    return ", ".join(names[:MAX_FIELDS])


def request_key(a: RequestArgs) -> str:
    """The idempotency key sent to the FindLand app: the caller's, or one derived from the request itself, so
    the same request sent again (after OUTCOME_UNKNOWN, or by a second press) replays instead of asking twice."""
    if a.idempotency_key:
        return a.idempotency_key
    basis = json.dumps([a.business_id, a.what.casefold(), a.when, a.party_size, a.guest_name.casefold()])
    return "fl-" + hashlib.sha256(basis.encode()).hexdigest()[:32]


class FindLand:
    """The tools' logic. `upstream` is the FindLand app's MCP (or the fake); `clock` and `random` are for tests."""

    def __init__(
        self,
        upstream: Upstream,
        *,
        handler_timeout: float = 50.0,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
        random: Callable[[], float] | None = None,
        receipts: Receipts | None = None,
    ) -> None:
        self.upstream = upstream
        self.receipts = receipts
        self.handler_timeout = handler_timeout
        self.clock = clock
        self.random = random
        self._handlers: dict[str, Callable[[Any, str], Awaitable[Envelope]]] = {
            "find_businesses": self.find_businesses,
            "get_business": self.get_business,
            "request_booking": self.request_booking,
            "get_booking": self.get_booking,
            "cancel_booking": self.cancel_booking,
            "answer_offer": self.answer_offer,
        }

    async def call(self, name: str, arguments: Mapping[str, Any], *, client: str | None = None) -> Envelope:
        """One tool call, start to end. Never raises for a refusal or an outside failure."""
        started = time.monotonic()
        request_id = f"req_{uuid.uuid4().hex[:16]}"
        tool = TOOLS[name]
        env: Envelope
        field: str | None = None
        try:
            args = tool.args.model_validate(dict(arguments))
        except ValidationError as e:
            field = bad_fields(e)
            env = self._refused(tool.card or "text", Code.INPUT_INVALID, request_id, field=field)
        else:
            try:
                env = await asyncio.wait_for(self._handlers[name](args, request_id), self.handler_timeout)
            except Exception as e:  # the safety net: an assistant always gets an envelope
                emit("tool.crashed", {"tool": name, "error": type(e).__name__, "request_id": request_id})
                code = Code.OUTCOME_UNKNOWN if tool.kind == "write" else Code.UPSTREAM_UNAVAILABLE
                env = self._refused(tool.card or "text", code, request_id)
        emit(
            "tool.called",
            {
                "tool": name,
                "outcome": "ok" if env.ok else (env.refusal.code if env.refusal else "refused"),
                "field": field,
                "mode": env.mode,
                "client": client,
                "ms": round((time.monotonic() - started) * 1000),
                "request_id": request_id,
            },
        )
        return env

    # ---------- the five tools ----------

    async def find_businesses(self, a: FindArgs, rid: str) -> Envelope:
        ask = Ask(query=a.query, town=a.town, when=a.when, party_size=a.party_size)
        up: dict[str, Any] = {"query": a.query}
        if a.town:
            up["town"] = a.town
        if a.when:
            up["when"] = a.when
        if a.party_size:
            up["partySize"] = a.party_size
        got = await self.upstream.call("find_businesses", up, write=False)
        if isinstance(got, Failed) or got.is_error:
            # A failed search is "search failed, count unknown", never zero results (kit 03 §6).
            return self._failed(got, "comparison", rid, write=False)
        raw = got.data.get("businesses")
        businesses = [b for b in raw if isinstance(b, Mapping)] if isinstance(raw, list) else []
        now = self.clock()
        ranking = rank(businesses, ask, now=now, random=self.random)
        data = comparison_view(ranking, ask, now=now)
        mode = self._mode([r["sample"] for r in data["results"]])
        return Envelope(ok=True, type="comparison", mode=mode, say=find_sentence(data), data=data, request_id=rid)

    async def get_business(self, a: BusinessArgs, rid: str) -> Envelope:
        got = await self.upstream.call("get_door", {"doorId": a.id}, write=False)
        if isinstance(got, Failed) or got.is_error:
            return self._failed(got, "business", rid, write=False)
        view = business_view(got.data, now=self.clock())
        mode = self._mode([view["sample"]])
        return Envelope(ok=True, type="business", mode=mode, say=business_sentence(view), data=view, request_id=rid)

    async def request_booking(self, a: RequestArgs, rid: str) -> Envelope:
        # The id the assistant sent must name a real business before anything is sent (kit rule 20).
        found = await self.upstream.call("get_door", {"doorId": a.business_id}, write=False)
        if isinstance(found, Failed) or found.is_error:
            return self._failed(found, "booking", rid, write=False)
        if found.data.get("canBook") is not True:
            why = said(found.data.get("whyNot")) or None
            return self._refused("booking", Code.NOT_BOOKABLE, rid, reason=why, mode=self._mode([sample(found.data)]))
        broken = rules.check(found.data, when=a.when, party_size=a.party_size, area=a.area, now=self.clock())
        if broken is not None:  # the owner's rules, checked before anything reaches the owner
            return self._refused(
                "booking", Code.RULE_BLOCKED, rid, reason=broken.reason, hint=broken.hint, mode=self._mode([sample(found.data)])
            )
        up = {
            "doorId": a.business_id,
            "what": a.what,
            "when": a.when,
            "partySize": a.party_size,
            "guestName": a.guest_name,
            "idempotencyKey": request_key(a),
        }
        got = await self.upstream.call("request_booking", up, write=True)
        return self._booking(got, found.data, rid)

    async def get_booking(self, a: BookingArgs, rid: str) -> Envelope:
        got = await self.upstream.call("get_booking", {"bookingId": a.id}, write=False)
        business = await self._business_of(got)
        return self._booking(got, business, rid, write=False)

    async def answer_offer(self, a: OfferArgs, rid: str) -> Envelope:
        """The owner's other time. The FindLand app has no call to answer an offer; its own next step is a new
        request at the offered time, which is what accepting sends. Turning it down sends nothing."""
        got = await self.upstream.call("get_booking", {"bookingId": a.id}, write=False)
        if isinstance(got, Failed) or got.is_error:
            return self._failed(got, "booking", rid, write=False)
        answer = got.data.get("ownerAnswer") if isinstance(got.data.get("ownerAnswer"), Mapping) else {}
        req = got.data.get("request") if isinstance(got.data.get("request"), Mapping) else {}
        assert isinstance(answer, Mapping) and isinstance(req, Mapping)
        other = answer.get("otherTime")
        if got.data.get("status") != "counter_offer" or not isinstance(other, str):
            return self._refused("booking", Code.OFFER_CLOSED, rid)
        business = await self._business_of(got)
        if not a.accept:
            view = booking_view(got.data, business)
            view["say"] = "The guest turned down the owner's other time. Nothing was sent."
            view["final"] = True
            return Envelope(
                ok=True, type="booking", mode=self._mode([view["sample"]]), say=booking_sentence(view), data=view, request_id=rid
            )
        key = "fl-offer-" + hashlib.sha256(f"{a.id}|{other}".encode()).hexdigest()[:32]
        up = {
            "doorId": got.data.get("doorId"),
            "what": req.get("what"),
            "when": other,
            "partySize": req.get("partySize"),
            "guestName": req.get("guestName"),
            "idempotencyKey": key,
        }
        sent = await self.upstream.call("request_booking", up, write=True)
        return self._booking(sent, business, rid)

    async def cancel_booking(self, a: BookingArgs, rid: str) -> Envelope:
        got = await self.upstream.call("cancel_booking", {"bookingId": a.id}, write=True)
        business = await self._business_of(got)
        return self._booking(got, business, rid)

    # ---------- shared ----------

    async def _business_of(self, got: Reply | Failed) -> Mapping[str, Any] | None:
        """The business a booking is with (the FindLand app names it `doorId` and reads it with `get_door`)."""
        if isinstance(got, Failed) or got.is_error or not isinstance(got.data.get("doorId"), str):
            return None
        found = await self.upstream.call("get_door", {"doorId": got.data["doorId"]}, write=False)
        return found.data if isinstance(found, Reply) and not found.is_error else None

    def _booking(self, got: Reply | Failed, business: Mapping[str, Any] | None, rid: str, *, write: bool = True) -> Envelope:
        if isinstance(got, Failed):
            return self._failed(got, "booking", rid, write=write)
        status = got.data.get("status")
        if not isinstance(status, str):
            return self._failed(got, "booking", rid, write=write)
        view = booking_view(got.data, business)
        if self.receipts is not None:
            view["receipt"] = self.receipts.note(view, business, self.clock())
        mode = self._mode([view["sample"]])
        if status == "refused":
            r = refusal(Code.BOOKING_REFUSED, reason=view["reason"])
            return Envelope(
                ok=False, type="booking", mode=mode, say=say_refusal(r.reason, r.next_step.hint), data=view, refusal=r, request_id=rid
            )
        if status == "requested":  # the FindLand app could not reach the owner
            r = refusal(Code.OWNER_UNREACHABLE)
            return Envelope(
                ok=False, type="booking", mode=mode, say=say_refusal(r.reason, r.next_step.hint), data=view, refusal=r, request_id=rid
            )
        return Envelope(ok=True, type="booking", mode=mode, say=booking_sentence(view), data=view, request_id=rid)

    def _failed(self, got: Reply | Failed, kind: Kind, rid: str, *, write: bool) -> Envelope:
        if isinstance(got, Failed):
            code = {"unavailable": Code.UPSTREAM_UNAVAILABLE, "unknown": Code.OUTCOME_UNKNOWN, "rejected": Code.UPSTREAM_REFUSED}[got.kind]
            if code == Code.OUTCOME_UNKNOWN and not write:
                code = Code.UPSTREAM_UNAVAILABLE
            return self._refused(kind, code, rid)
        message = str(got.data.get("error") or "")
        if re.match(r"No (door|booking) with id", message):
            return self._refused(kind, Code.NOT_FOUND, rid)  # never echo the id back
        return self._refused(kind, Code.UPSTREAM_REFUSED, rid, reason=line(message, 200) or None)

    def _refused(
        self,
        kind: Kind,
        code: Code,
        rid: str,
        *,
        field: str | None = None,
        reason: str | None = None,
        hint: str | None = None,
        mode: Mode | None = None,
    ) -> Envelope:
        r = refusal(code, field=field, reason=reason, hint=hint)
        return Envelope(
            ok=False, type=kind, mode=mode or self.upstream.mode, say=say_refusal(r.reason, r.next_step.hint), refusal=r, request_id=rid
        )

    def _mode(self, samples: list[bool]) -> Mode:
        """Fixture when the fake answers, or when everything shown is sample data: never shown as live."""
        if self.upstream.mode == "fixture":
            return "fixture"
        return "fixture" if samples and all(samples) else "live"


# ---------- the sentences ----------


def say_refusal(reason: str, hint: str) -> str:
    return f"Refused: {reason} Next: {hint}"


def find_sentence(d: Mapping[str, Any]) -> str:
    n, can = d["count"], d["bookable"]
    if n == 0:
        out = "Nothing matches that request."
        if d["left_out"]:
            out += f" {len(d['left_out'])} left out: {d['left_out'][0]['reason']}"
        return out + " Try other words, another town or another time."
    first = d["results"][0]
    return f"Found {n} {'business' if n == 1 else 'businesses'}; {can} can be asked now. First: {first['name']}, {first['town']}."


def business_sentence(v: Mapping[str, Any]) -> str:
    if v["bookable"]:
        return f"{v['name']} in {v['town']} can be asked for a booking now."
    return f"{v['name']} in {v['town']} cannot be asked through FindLand now. {v['why_not'] or ''}".strip()


def booking_sentence(v: Mapping[str, Any]) -> str:
    who = v["business"].get("name") or "The business"
    when = f" for {v['request']['day']}, {v['request']['clock']}" if v["request"].get("day") else ""
    return f"{who}{when}: {v['say']}"


def text_answer(env: Envelope) -> str:
    """The text a host without cards reads: complete on its own. The first line states the outcome, the last
    says the mode."""
    lines = [env.say]
    d = env.data or {}
    if env.type == "comparison" and env.ok:
        for r in d.get("results", []):
            lines.append(f"{r['rank']}. {r['name']}, {r['town']}. {r.get('line', '')} id: {r['id']}")
            for f in r["facts"][:4]:
                src = f" (source: {f['source']}, {f['read_at']})" if f["source"] else ""
                lines.append(f"   {f['about']}: {f['value']}{src}")
        for x in d.get("left_out", []):
            lines.append(f"Left out: {x['name']}. {x['reason']}")
        if d.get("more"):
            lines.append(f"{d['more']} more fit; ask with other words to see them.")
        if d.get("results"):
            lines.append("Order: fits the time, then bookable now, then how reliably the owner answers. Places are never sold.")
    elif env.type == "business" and env.ok:
        for f in d.get("facts", []):
            src = f" (source: {f['source']}, {f['read_at']})" if f["source"] else ""
            lines.append(f"{f['about']}: {f['value']}{src}")
        if d.get("times") and d.get("bookable"):
            lines.append("Times that fit the owner's hours: " + ", ".join(t["label"] for t in d["times"]) + ".")
        lines.append(f"id: {d.get('id')}")
    elif env.type == "booking" and d:
        lines.append(f"Booking id: {d.get('id')}. Status: {d.get('status')}.")
        if d.get("next_step"):
            lines.append(f"Next: {d['next_step']}")
    lines.append(f"Mode: {env.mode}.")
    return "\n".join(lines)
