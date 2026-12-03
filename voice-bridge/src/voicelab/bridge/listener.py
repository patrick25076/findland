
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

__all__ = [
    "BURST_CORRECTIONS",
    "CLAIMS",
    "CORRECTIONS",
    "QUESTION_IGNORE",
    "QUESTION_JOINS",
    "Claim",
    "RulesListener",
    "burst_correction_for",
    "burst_late_correction_for",
    "claims_for",
    "correction_for",
    "count_questions",
    "first_question",
    "fold",
    "question_ignore_for",
    "question_joins_for",
]


@dataclass(frozen=True)
class Claim:

    tool: str
    pattern: str
    requires: str = ""


CLAIMS: dict[str, tuple[Claim, ...]] = {
}

NO_TOOL_CORRECTIONS: dict[str, str] = {
    "en": (
        "(Careful: you did NOT send anything. You have no tool that sends confirmations, "
        "invoices or messages. Tell the caller the team WILL send it on the chosen channel, "
        "and do not say it has already been sent.)"
    ),
}

REPEAT_CORRECTIONS: dict[str, str] = {
    "en": (
        "(Careful: you have said the same thing three times in a row and the caller is not "
        "getting anywhere. Continue from the caller's latest clear information. Keep the "
        "details already collected and ask one question about what is still missing. "
        "Do not restart the greeting, business introduction, or answered questions. "
        "If the caller is silent, follow the silence protocol without a new introduction.)"
    ),
}

CORRECTIONS: dict[str, str] = {
    "en": (
        "(Careful: what you just confirmed is NOT recorded in the system, because the "
        "tool {tool} was not called. Tell the caller you are still checking, ask what is "
        "missing or call {tool} now, and do not confirm anything that is not recorded.)"
    ),
}

BURST_CORRECTIONS: dict[str, str] = {
    "en": (
        "(Careful: you asked {n} questions in one turn. The caller only heard the first: "
        '"{first}" and is answering it now. Do NOT repeat the question. Say only '
        '"I\'m listening." and stop. The rule from here: ONE question per turn, then wait '
        "for the answer.)"
    ),
}

BURST_LATE_CORRECTIONS: dict[str, str] = {
    "en": (
        "(Careful: you asked {n} questions in one turn. The rule: ONE question per turn, "
        "then stop and wait for the answer. Do not repeat the questions; wait for the "
        "caller's answer to the first and go on one question at a time.)"
    ),
}

_QUESTION_RE = re.compile(r"\?+")

QUESTION_JOINS: dict[str, str] = {
    "en": r"[,;]\s*(?:and\s+|or\s+)?(?:what|which|how|where|when|who|whether|do you|did you)\b",
}


def question_joins_for(language: str) -> str | None:
    return QUESTION_JOINS.get((language or "").strip().lower()[:2])


QUESTION_IGNORE: dict[str, str] = {
    "en": (
        r"(sorry,? )?(i did not|i didn't) (catch|understand) that\.? ?(could you|can you) "
        r"(repeat|say) (that|it)( again)?,? please\?"
        r"|(could|can) you repeat that(,? please)?\?|pardon\??|are you still there\?"
    ),
}


def question_ignore_for(language: str) -> str | None:
    return QUESTION_IGNORE.get((language or "").strip().lower()[:2])


STALL_TEXTS: dict[str, dict[str, str]] = {
    "en": {
        "post_tool": (
            "(System: the tool call has finished but the caller heard nothing. Tell the "
            "caller the result now, in one sentence. If the call was interrupted before "
            "completing, apologise briefly and redo it.)"
        ),
        "mid_speech": (
            "(System: your speech stopped mid-sentence and the caller hears dead air. "
            "CONTINUE from exactly where you stopped; do not restart the sentence, do not "
            "apologise.)"
        ),
    },
}


def stall_text_for(language: str, kind: str) -> str | None:
    return STALL_TEXTS.get((language or "").strip().lower()[:2], {}).get(kind)


def fold(text: str) -> str:
    stripped = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in stripped if not unicodedata.combining(ch)).lower()


def claims_for(language: str) -> tuple[Claim, ...]:
    return CLAIMS.get((language or "").strip().lower()[:2], ())


TOOL_FAILED_NOTES: dict[str, str] = {
    "en": (
        "CAREFUL: this tool did NOT succeed (see 'error'). Do not tell the caller anything "
        "was noted, recorded or changed. Do what the error asks (ask for what is missing or "
        "correct it), and if it cannot be saved now, say so honestly and that the team will "
        "handle it."
    ),
}


STALL_NUDGES: dict[str, str] = {
    "en": (
        "(SYSTEM: the caller has been waiting several seconds and hears nothing. Continue NOW, "
        "briefly, from the last thing they said. Do not apologise and do not say you did not "
        "understand.)"
    ),
}


def stall_nudge_for(language: str) -> str | None:
    return STALL_NUDGES.get((language or "").lower()[:2])


def tool_failed_note_for(language: str) -> str | None:
    return TOOL_FAILED_NOTES.get((language or "").lower()[:2])


def repeat_correction_for(language: str) -> str | None:
    return REPEAT_CORRECTIONS.get((language or "").lower()[:2])


def no_tool_correction_for(language: str) -> str | None:
    return NO_TOOL_CORRECTIONS.get((language or "").lower()[:2])


def correction_for(language: str) -> str | None:
    return CORRECTIONS.get((language or "").strip().lower()[:2])


def burst_correction_for(language: str) -> str | None:
    return BURST_CORRECTIONS.get((language or "").strip().lower()[:2])


def burst_late_correction_for(language: str) -> str | None:
    return BURST_LATE_CORRECTIONS.get((language or "").strip().lower()[:2])


def count_questions(text: str, joins: str | None = None, ignore: str | None = None) -> int:
    folded = fold(text or "")
    if ignore:
        folded = re.sub(ignore, " ", folded, flags=re.IGNORECASE)
    marks = len(_QUESTION_RE.findall(folded))
    if not marks or not joins:
        return marks
    pattern = re.compile(joins, re.IGNORECASE)
    words = re.compile(_INTERROGATIVES.get(_language_of(joins), _INTERROGATIVES["en"]), re.I)
    extra = 0
    for sentence in re.split(r"(?<=[.!?])\s+", folded):
        if not sentence.rstrip().endswith("?"):
            continue
        for match in pattern.finditer(sentence):
            if words.search(sentence[: match.start()]):
                extra += 1
    return marks + extra


_INTERROGATIVES: dict[str, str] = {
    "en": r"\b(what|which|how|where|when|who|whether|do you|did you|would you|could you)\b",
}


def _language_of(joins: str) -> str:
    for lang, pattern in QUESTION_JOINS.items():
        if pattern == joins:
            return lang
    return "en"


def first_question(text: str) -> str:
    match = _QUESTION_RE.search(text or "")
    if match is None:
        return (text or "").strip()
    return text[: match.end()].strip()


class RulesListener:

    def __init__(self, claims: tuple[Claim, ...]) -> None:
        self._claims = tuple(
            (c.tool, re.compile(c.pattern, re.IGNORECASE), c.requires) for c in claims
        )

    @property
    def active(self) -> bool:
        return bool(self._claims)

    def unbacked_all(
        self, text: str, fired: set[str], declared: set[str] | None = None
    ) -> list[str]:
        folded = fold(text)
        out: list[str] = []
        for tool, pattern, requires in self._claims:
            options = [t.strip() for t in tool.split("|") if t.strip()]
            if options and declared is not None and options[0] not in declared:
                continue
            if requires and requires not in fired:
                continue
            if not pattern.search(folded) or any(t in fired for t in options):
                continue
            owed = options[0] if options else ""
            if owed not in out:
                out.append(owed)
        return out

    def unbacked(self, text: str, fired: set[str], declared: set[str] | None = None) -> str | None:
        folded = fold(text)
        for tool, pattern, requires in self._claims:
            options = [t.strip() for t in tool.split("|") if t.strip()]
            if options and declared is not None and options[0] not in declared:
                continue
            if requires and requires not in fired:
                continue
            if pattern.search(folded) and not any(t in fired for t in options):
                return options[0] if options else ""
        return None
