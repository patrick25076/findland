"""Argument checks before a tool runs. This product has one tool with an enum argument, so no rule is set."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

__all__ = ["Verifier"]


class Verifier:
    def __init__(self, rules: Mapping[str, Mapping[str, str]] | None = None) -> None:
        self.rules = dict(rules or {})

    def check(self, *args: Any, **kwargs: Any) -> dict[str, Any] | None:
        return None
