"""The business's own look on its card: a colour white text reads on, a logo only as a checked data address."""

from findland_mcp.views import contrast, fallback_accent, look, monogram, prose, readable_accent


def test_the_accent_is_darkened_until_white_text_reads_on_it() -> None:
    for colour in ("#ffff00", "#bdefd9", "#2d5bd7", "#000000"):
        assert contrast(readable_accent(colour), "#ffffff") >= 4.5
    assert readable_accent("#2d5bd7") == "#2d5bd7"  # already readable: unchanged
    assert fallback_accent("Kaamos Putki") == fallback_accent("Kaamos Putki")


def test_a_logo_is_taken_only_as_a_small_data_image() -> None:
    ok = {"name": "Lumi LVI", "facts": [{"about": "logo", "value": "data:image/png;base64,iVBORw0KGgo="}]}
    remote = {"name": "Lumi LVI", "facts": [{"about": "logo", "value": "https://lumi.example/logo.png"}]}
    sneaky = {"name": "Lumi LVI", "facts": [{"about": "logo", "value": 'data:image/png;base64,AAA" onerror="x'}]}
    assert look(ok)["logo"].startswith("data:image/png")
    assert "logo" not in look(remote) and "logo" not in look(sneaky)
    assert monogram("Pohjois-Pohjanmaan Lämpö- ja Vesijohtoasennus Oy") == "PP"


def test_facts_become_one_paragraph_with_numbered_sources() -> None:
    facts = [
        {"about": "offer", "value": "Leaks", "source": "https://a.example/p", "read_at": "2026-12-03T08:00:00Z"},
        {"about": "area", "value": "Kallio", "source": "https://a.example/a", "read_at": "2026-12-03T08:00:00Z"},
        {"about": "hours", "value": "Daily 7 to 17", "source": "https://a.example/p", "read_at": "2026-12-03T08:00:00Z"},
    ]
    parts, notes = prose(facts, "Helsinki", "phone")
    text = "".join(p["text"] for p in parts)
    assert text == "In Helsinki. Leaks. Covers Kallio. Open daily 7 to 17. Takes bookings by phone."
    assert [p["note"] for p in parts if p["note"]] == [1, 2, 1]
    assert [n["short"] for n in notes] == ["a.example/p", "a.example/a"]
