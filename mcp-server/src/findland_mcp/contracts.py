"""The shapes every tool answers with: one envelope, and refusals from a closed list.

A refusal is a returned value with a code, the reason and the next step; throw only for bugs. A reason
never echoes an argument's value. Every answer says its mode: `live`, or `fixture` when the data is sample data.
"""

from enum import StrEnum
from typing import Any, Final, Literal

from pydantic import BaseModel, ConfigDict

Mode = Literal["live", "fixture"]
Kind = Literal[
    "comparison",
    "business",
    "booking",
    "aurora",
    "places",
    "now",
    "trip",
    "plan",
    "tips",
    "weather",
    "run",
    "pick",
    "spot",
    "slots",
    "price",
    "table",
    "answer",
    "board",
    "text",
]

CODES_VERSION: Final = 1


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class NextStep(Strict):
    tool: str | None = None
    hint: str


class Refusal(Strict):
    code: str
    reason: str
    next_step: NextStep


class Envelope(Strict):
    """Every tool's `structuredContent`. `type` names the card that draws it; `say` is the first sentence."""

    ok: bool
    type: Kind
    mode: Mode
    say: str
    data: dict[str, Any] | None = None
    refusal: Refusal | None = None
    request_id: str


class Code(StrEnum):
    INPUT_INVALID = "INPUT_INVALID"
    NOT_FOUND = "NOT_FOUND"
    NOT_BOOKABLE = "NOT_BOOKABLE"
    BOOKING_REFUSED = "BOOKING_REFUSED"
    OWNER_UNREACHABLE = "OWNER_UNREACHABLE"
    UPSTREAM_REFUSED = "UPSTREAM_REFUSED"
    UPSTREAM_UNAVAILABLE = "UPSTREAM_UNAVAILABLE"
    OUTCOME_UNKNOWN = "OUTCOME_UNKNOWN"
    RULE_BLOCKED = "RULE_BLOCKED"
    OFFER_CLOSED = "OFFER_CLOSED"
    RATE_LIMITED = "RATE_LIMITED"
    KEY_REUSED = "KEY_REUSED"


# (reason, next tool or None, hint). Fixed words: no argument value is ever placed in them.
TEXT: Final[dict[Code, tuple[str, str | None, str]]] = {
    Code.INPUT_INVALID: ("An argument is missing or malformed.", None, "Fix that field and call again."),
    Code.NOT_FOUND: (
        "Nothing with that id was found.",
        "find_businesses",
        "Use an id exactly as find_businesses or request_booking returned it.",
    ),
    Code.NOT_BOOKABLE: (
        "FindLand can't reach this business yet.",
        "get_business",
        "Contact them yourself for now.",
    ),
    Code.BOOKING_REFUSED: (
        "The request was refused.",
        "find_businesses",
        "Tell the guest why, and offer the business's own phone or email, or another business.",
    ),
    Code.OWNER_UNREACHABLE: (
        "The owner could not be reached, so nothing was booked.",
        "get_business",
        "Give the guest the business's own phone or email, with its source link.",
    ),
    Code.UPSTREAM_REFUSED: (
        "FindLand's booking service said no.",
        None,
        "Tell the guest, and do not repeat the same call unchanged.",
    ),
    Code.UPSTREAM_UNAVAILABLE: (
        "FindLand's booking service did not answer, so nothing was changed.",
        None,
        "Try the same call again in a minute.",
    ),
    Code.OUTCOME_UNKNOWN: (
        "The request may or may not have reached the owner.",
        "request_booking",
        "Call request_booking again with exactly the same arguments: the same request is never sent twice.",
    ),
    Code.RULE_BLOCKED: (
        "Outside the owner's rules, so nothing was sent.",
        "get_business",
        "Offer the user a time inside the owner's days and hours.",
    ),
    Code.KEY_REUSED: (
        "This idempotency key was already used for a different request, so nothing was sent.",
        "request_booking",
        "Use a new key for a new request, or send the first request's arguments to see its booking.",
    ),
    Code.RATE_LIMITED: (
        "Too many requests right now, so nothing was sent.",
        None,
        "Wait a little, then call again.",
    ),
    Code.OFFER_CLOSED: (
        "This booking has no open offer from the owner.",
        "get_booking",
        "Read the booking's status and follow its next step.",
    ),
}


def refusal(code: Code, *, field: str | None = None, reason: str | None = None, hint: str | None = None) -> Refusal:
    """The refusal for `code`. `field` names the bad argument (never its value). `reason` replaces the fixed
    reason only with words from FindLand's own service (a booking's refusal reason), never from a website."""
    fixed, tool, default_hint = TEXT[code]
    said = reason or fixed
    if field:
        said = f"{said} Field: {field}."
    return Refusal(code=code.value, reason=said, next_step=NextStep(tool=tool, hint=hint or default_hint))
