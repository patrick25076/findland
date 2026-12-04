from typing import Any

from findland_mcp.board import auto_board, events_board, nature_board, short_day, sights_board, signals_board, transit_board

SRC = {"name": "Somewhere", "url": "https://example.org/", "licence": "CC BY 4.0"}


def test_events_are_rows_with_their_own_links() -> None:
    d = {
        "events": [
            {
                "name": "Christmas market",
                "start": "2026-12-12",
                "end": "2026-12-13",
                "place": "Lordi's Square",
                "url": "https://www.visitrovaniemi.fi/event/x/",
            },
            {"name": "Concert", "start": "2026-12-14T19:00", "end": None, "place": None, "url": "javascript:alert(1)"},
        ],
        "from": "2026-12-12",
        "to": "2026-12-19",
        "source": SRC,
    }
    b = events_board(d)
    assert b["title"] == "What's on" and b["big"] == {"value": "2", "label": "events"}
    assert b["rows"][0]["sub"] == "Sat 12 Dec to Sun 13 Dec · Lordi's Square" and b["rows"][0]["url"].startswith("https://")
    assert b["rows"][1]["url"] is None and b["rows"][1]["sub"] == "Mon 14 Dec 19:00"  # a link that is not https is dropped
    assert b["sources"] == [SRC]


def test_sights_keep_a_photo_only_with_its_credit_and_from_commons() -> None:
    good = {
        "url": "https://upload.wikimedia.org/a.jpg",
        "author": "Ann",
        "licence": "CC BY-SA 4.0",
        "page": "https://commons.wikimedia.org/wiki/File:a.jpg",
    }
    d = {
        "sights": [
            {
                "name": "Arktikum",
                "kind": "museum",
                "lat": 66.51,
                "lng": 25.73,
                "km": 0.9,
                "wikipedia": "https://en.wikipedia.org/wiki/Arktikum",
                "photo": good,
            },
            {
                "name": "Bridge",
                "kind": "bridge",
                "lat": 66.5,
                "lng": 25.7,
                "km": 1.2,
                "photo": {**good, "url": "https://evil.example/a.jpg"},
            },
            {"name": "Church", "kind": "church", "lat": 66.49, "lng": 25.72, "km": 1.5, "photo": {**good, "author": ""}},
        ],
        "source": SRC,
    }
    b = sights_board(d, "the centre")
    assert [r["photo"] is not None for r in b["rows"]] == [True, False, False]
    assert b["rows"][0]["photo"]["credit"] == "Ann, CC BY-SA 4.0" and b["rows"][0]["right"] == "0.9 km"
    assert [p["n"] for p in b["points"]] == [1, 2, 3] and b["place"] == "the centre"


def test_parks_and_buses() -> None:
    parks = nature_board(
        {
            "areas": [{"name": "Pyhä-Luosto", "kind": "national park", "lat": 67.0, "lng": 27.0, "km": 112.4, "hectares": 14200}],
            "source": SRC,
        }
    )
    assert parks["rows"][0]["sub"] == "National park · 142 km²" and parks["chips"] == ["1 national park"]
    trip: dict[str, Any] = {
        "from": "Airport",
        "to": "Centre",
        "trips": [
            {
                "leave": "09:05",
                "arrive": "09:25",
                "minutes": 20,
                "legs": [
                    {"mode": "WALK", "line": None, "from": "Airport", "to": "Stop"},
                    {"mode": "BUS", "line": "8", "from": "Lentoasema", "to": "Keskusta"},
                ],
            }
        ],
        "source": SRC,
    }
    bus = transit_board(trip)
    assert bus["rows"][0]["title"] == "09:05 → 09:25" and bus["rows"][0]["sub"] == "bus 8 from Lentoasema · a short walk"
    long_walk = {
        **trip,
        "trips": [{**trip["trips"][0], "legs": [{"mode": "WALK", "leave": "09:05", "arrive": "09:40"}, trip["trips"][0]["legs"][1]]}],
    }
    assert transit_board(long_walk)["rows"][0]["sub"] == "bus 8 from Lentoasema · 35 min on foot"
    assert transit_board({"from": "A", "to": "B", "trips": [], "source": SRC})["note"]


def test_any_answer_with_a_list_of_named_things_gets_a_board() -> None:
    d: dict[str, Any] = {
        "sources": [SRC],
        "results": [
            {
                "name": "Husky farm",
                "priceAdultEur": 95,
                "website": "https://farm.example/",
                "lat": 66.6,
                "lng": 25.9,
                "kind": "husky safari",
            }
        ],
    }
    b = auto_board("compare_things", d)
    assert b is not None and b["title"] == "Compare things"
    assert b["rows"][0] == {
        "n": 1,
        "title": "Husky farm",
        "sub": "husky safari",
        "right": "€95",
        "url": "https://farm.example/",
        "lat": 66.6,
        "lng": 25.9,
        "photo": None,
    }
    assert auto_board("x", {"sources": [SRC], "note": "nothing"}) is None  # a list of sources is not an answer


def test_town_signals_board() -> None:
    d = {
        "place": "Rovaniemi",
        "localTime": "2026-12-04 13:48 Finnish time",
        "airportWeather": {"tempC": -7},
        "weatherWarnings": [{"headline": "Yellow traffic weather warning: Western Lapland"}],
        "roads": {"routes": [{"key": "airport", "now": {"word": "normal"}}]},
        "lines": [
            {"topic": "roads", "line": "Road 4: normal at 13:22."},
            {"topic": "roads", "line": "A road rating is a model, not a closure."},
        ],
        "buses": {"line": "8", "from": "Rautatieasema", "toVillage": ["14:30", "15:15", "16:00", "16:45"]},
        "sources": [SRC],
    }
    b = signals_board(d)
    assert b["big"] == {"value": "-7°", "label": "at the airport"}
    assert b["rows"][0]["title"] == "Bus 8 to Santa Claus Village" and b["rows"][0]["right"] == "14:30, 15:15, 16:00"
    assert b["chips"][1] == "Airport road: normal"
    assert (
        b["rows"][1]["title"] == "Road 4"
        and b["rows"][1]["sub"] == "normal at 13:22."
        and b["note"] == "A road rating is a model, not a closure."
    )


def test_short_day() -> None:
    assert short_day("2026-12-12") == "Sat 12 Dec" and short_day("2026-12-12T18:00") == "Sat 12 Dec 18:00" and short_day("soon") == "soon"


def test_town_signals_says_the_warning_and_the_first_road() -> None:
    from findland_mcp.tools import pass_sentence

    d = {
        "weatherWarnings": [{"headline": "Yellow traffic weather warning: Western Lapland"}],
        "lines": [{"line": "Road 4: poor at 14:00. Surface -9 °C."}],
    }
    assert pass_sentence("town_signals", d) == "Yellow traffic weather warning: Western Lapland. Road 4: poor at 14:00."
    assert pass_sentence("town_signals", {}) == "Roads and weather in Rovaniemi right now."


def test_a_shortened_text_ends_after_a_whole_word_with_an_ellipsis() -> None:
    from findland_mcp.board import clip, events_page_board, row

    assert clip("Arctic Lights Festival in the old town", 20) == "Arctic Lights…"
    assert clip("Arctic Lights Festival, then more", 24) == "Arctic Lights Festival…"
    assert clip("Short enough", 20) == "Short enough" and clip("Supercalifragilisticexpialidocious", 10) == "Supercali…"
    assert row("Christmas market on Lordi's Square with reindeer " * 3)["title"].endswith("Lordi's Square with…")
    b = events_page_board("Levi", {"name": "Levi", "url": "https://www.levi.fi/en/events/"})
    assert b["rows"][0]["url"] == "https://www.levi.fi/en/events/" and b["sources"][0]["url"] == "https://www.levi.fi/en/events/"
    assert b["note"] == "FindLand reads only Visit Rovaniemi's calendar for now." and b["place"] == "Levi"


def test_an_overnight_coach_says_the_day_it_arrives() -> None:
    from findland_mcp.board import arrival_day

    trip = {
        "day": "2026-12-05",
        "leave": "09:34",
        "arrive": "17:46",
        "minutes": 1932,
        "legs": [{"mode": "BUS", "line": None, "operator": "Eskelisen"}],
    }
    assert arrival_day(trip) == "2026-12-06"
    rows = transit_board({"from": "Utsjoki", "to": "Kilpisjärvi", "trips": [trip], "today": "2026-12-04"}, "Coach and train")["rows"]
    assert rows[0]["title"] == "Sat 5 Dec 09:34 → Sun 6 Dec 17:46"
    same_day = {**trip, "minutes": 492}
    assert transit_board({"trips": [same_day], "today": "2026-12-05"})["rows"][0]["title"] == "09:34 → 17:46"
