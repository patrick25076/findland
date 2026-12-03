
from __future__ import annotations

IDLE_PROMPTS: dict[str, str] = {
    "en": (
        "(The caller has said nothing for a few seconds. Ask briefly and politely whether "
        "they are still there.)"
    ),
}

IDLE_FAREWELLS: dict[str, str] = {
    "en": "(The caller still does not answer. Say a short goodbye and end the call.)",
}

FAREWELL_PATTERNS: dict[str, str] = {
    "en": r"\b(goodbye|bye( bye)?|have a (good|nice|great|lovely) (day|evening|one)|take care)\b",
}


def idle_prompt(language: str) -> str | None:
    return IDLE_PROMPTS.get(_lang(language))


def idle_farewell(language: str) -> str | None:
    return IDLE_FAREWELLS.get(_lang(language))


def farewell_pattern(language: str) -> str | None:
    return FAREWELL_PATTERNS.get(_lang(language))


def _lang(language: str) -> str:
    return (language or "").strip().lower()[:2]
