"""The offline ranking cases (evals/ranking_cases.json) all hold."""

from pathlib import Path

from findland_mcp.evals import run


def test_every_ranking_case_holds() -> None:
    total, failures = run(Path(__file__).parent.parent / "evals" / "ranking_cases.json")
    assert total >= 10
    assert failures == []
