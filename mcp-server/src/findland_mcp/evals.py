"""Runs the offline ranking cases: `uv run python -m findland_mcp.evals evals/ranking_cases.json`.

Each case is a request, the businesses the FindLand app would return, and what must hold: an exact order, who is
left out, a set of ties, an order that does not change on a rerun or without price fields, chips, the cap.
Exit code 1 when any case fails.
"""

import json
import sys
from collections.abc import Mapping, Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

from findland_mcp.rank import Ask, rank


def ids(businesses: Sequence[Mapping[str, Any]], ask: Ask, now: datetime) -> list[str]:
    return [r.id for r in rank(businesses, ask, now=now).ranked]


def check(case: Mapping[str, Any], now: datetime) -> list[str]:
    ask = Ask(**case["ask"])
    found = rank(case["businesses"], ask, now=now)
    order = [r.id for r in found.ranked]
    want = case["expect"]
    errors: list[str] = []
    if "order" in want and order != want["order"]:
        errors.append(f"order {order} != {want['order']}")
    if "left_out" in want and sorted(x.id for x in found.left_out) != sorted(want["left_out"]):
        errors.append(f"left out {[x.id for x in found.left_out]} != {want['left_out']}")
    if "tie_set" in want and sorted(order) != sorted(want["tie_set"]):
        errors.append(f"tie set {order} != {want['tie_set']}")
    if want.get("stable") and ids(case["businesses"], ask, now) != order:
        errors.append("order changed on a rerun")
    if "same_order_without" in want:
        bare = [{k: v for k, v in b.items() if k not in want["same_order_without"]} for b in case["businesses"]]
        if ids(bare, ask, now) != order:
            errors.append("a price or fee field changed the order")
    for bid, keys in want.get("chips", {}).items():
        got = next((r for r in found.ranked if r.id == bid), None)
        have = {c["key"] for c in got.chips} if got else set()
        if not set(keys) <= have:
            errors.append(f"chips of {bid}: {sorted(have)} lacks {keys}")
    if "count" in want and len(order) != want["count"]:
        errors.append(f"count {len(order)} != {want['count']}")
    if "more" in want and found.more != want["more"]:
        errors.append(f"more {found.more} != {want['more']}")
    return errors


def run(path: Path) -> tuple[int, list[str]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    now = datetime.fromisoformat(data["now"])
    failures = []
    for case in data["cases"]:
        for e in check(case, now):
            failures.append(f"{case['name']}: {e}")
    return len(data["cases"]), failures


def main() -> None:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "evals/ranking_cases.json")
    total, failures = run(path)
    for f in failures:
        sys.stdout.write(f"FAIL {f}\n")
    sys.stdout.write(f"{total - len({f.split(':')[0] for f in failures})}/{total} ranking cases pass\n")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
