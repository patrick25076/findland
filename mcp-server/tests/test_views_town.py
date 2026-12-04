from findland_mcp.views import based_in


def test_a_business_based_in_another_town_says_so() -> None:
    facts = [{"about": "town", "value": "Rovaniemi", "source": "https://example.fi"}]
    assert based_in("Saariselkä", facts) == "Saariselkä (based in Rovaniemi)"
    assert based_in("Ylläs", [{"about": "town", "value": "Äkäslompolo"}]) == "Ylläs"  # a village of the same town
    assert based_in("Ylläs", [{"about": "town", "value": "Kallo"}]) == "Ylläs"  # a place we do not know: no claim
    assert based_in("Levi", []) == "Levi"
