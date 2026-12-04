"""The town registry: names found in plain words, the nearest town to a point, and every id in a shape the feeds take."""

import re

import pytest

from findland_mcp import townnow
from findland_mcp.towns import LAPLAND, TOWNS, fold, in_lapland, km_between, nearest, town_of


@pytest.mark.parametrize(
    ("text", "key"),
    [
        ("Levi", "levi"),
        ("LEVI", "levi"),
        ("kittila", "levi"),
        ("Kittilä", "levi"),
        ("Levi ski resort", "levi"),
        ("akaslompolo", "yllas"),
        ("Äkäslompolo", "yllas"),
        ("Ylläs", "yllas"),
        ("saariselka", "saariselka"),
        ("Saariselkä, Finland", "saariselka"),
        ("Saariselkä, Inari", "saariselka"),
        ("Luosto, Sodankylä", "luosto"),
        ("Kilpisjärvi, Enontekiö", "kilpisjarvi"),
        ("Ivalo, Inari", "ivalo"),
        ("Inari", "inari"),
        ("Anár", "inari"),
        ("Soađegilli", "sodankyla"),
        ("Kemi", "kemi"),
        ("Kemijärvi", "kemijarvi"),
        ("kemijarvi", "kemijarvi"),
        ("Torneå", "tornio"),
        ("Pyhätunturi", "pyha"),
        ("I'm staying in Hetta next week", "hetta"),
        ("Santa Claus Village", "rovaniemi"),
        ("  rovaniemi  ", "rovaniemi"),
    ],
)
def test_a_town_is_found_by_name_alias_case_or_accent(text: str, key: str) -> None:
    town = town_of(text)
    assert town is not None and town.key == key


@pytest.mark.parametrize("text", [None, "", "   ", "Helsinki", "the airport", "Rovaniemi to Levi", "Kemi-Tornio", "leviathan"])
def test_no_town_or_two_towns_is_none(text: str | None) -> None:
    assert town_of(text) is None


def test_a_long_text_is_cut_before_it_is_read() -> None:
    assert town_of("x " * 200 + "Levi") is None
    assert town_of("Levi " + "x " * 200) is not None


def test_km_between_known_distances() -> None:
    assert km_between((66.5039, 25.7294), (66.5039, 25.7294)) == 0
    assert km_between((60.0, 25.0), (61.0, 25.0)) == pytest.approx(111.2, abs=0.1)  # one degree of latitude
    rovaniemi, levi = (TOWNS["rovaniemi"].lat, TOWNS["rovaniemi"].lng), (TOWNS["levi"].lat, TOWNS["levi"].lng)
    assert km_between(rovaniemi, levi) == pytest.approx(km_between(levi, rovaniemi))
    assert 140 < km_between(rovaniemi, levi) < 160


def test_nearest_town_to_a_point() -> None:
    assert nearest(66.5433, 25.8458).key == "rovaniemi"  # Santa Claus Village
    assert nearest(67.70, 24.85).key == "levi"  # Kittilä airport
    assert nearest(68.61, 27.41).key == "ivalo"  # Ivalo airport
    assert nearest(69.06, 20.80).key == "kilpisjarvi"
    assert nearest(60.17, 24.94).key == "kemi"  # Helsinki: the nearest is still a Lapland town
    for town in TOWNS.values():
        assert nearest(town.lat, town.lng) is town


def test_every_town_is_inside_lapland() -> None:
    assert LAPLAND["south"] < LAPLAND["north"] and LAPLAND["west"] < LAPLAND["east"]
    for town in TOWNS.values():
        assert in_lapland(town.lat, town.lng), town.key
    assert not in_lapland(60.17, 24.94)  # Helsinki
    assert not in_lapland(69.65, 18.96)  # Tromsø


def test_keys_and_aliases_are_unique_and_lower_case() -> None:
    owner: dict[str, str] = {}
    for key, town in TOWNS.items():
        assert key == town.key and re.fullmatch(r"[a-z]+", key)
        assert len(set(town.aliases)) == len(town.aliases), key
        for alias in town.aliases:
            assert alias == alias.casefold() == alias.strip(), alias
        for name in (town.key, town.name, *town.aliases):
            assert owner.setdefault(fold(name), key) == key, f"{name} is both {owner[fold(name)]} and {key}"


def test_ids_are_well_formed() -> None:
    for town in TOWNS.values():
        if town.airport is not None:
            assert re.fullmatch(r"[A-Z]{3}", town.airport["code"]) and town.airport["name"]
            assert 0 <= town.airport["km"] < 200 and in_lapland(town.airport["lat"], town.airport["lng"])
        if town.station is not None:
            assert re.fullmatch(r"[A-ZÄÖ]{2,4}", town.station["code"]) and town.station["name"] and 0 <= town.station["km"] <= 150
        if town.camera is not None:
            cam = town.camera
            assert re.fullmatch(r"C\d{5}", cam["id"]) and re.fullmatch(rf"{cam['id']}\d{{2}}", cam["preset"]), town.key
            assert re.search(r"\bRoad \d+\b", cam["name"]) and 0 <= cam["km"] < 35
        if town.road_weather is not None:
            assert isinstance(town.road_weather, int) and 1000 <= town.road_weather <= 99999
        if town.fmi_station is not None:
            assert re.fullmatch(r"\d{6}", town.fmi_station)
        if town.live is not None:
            assert re.fullmatch(r"[A-Za-z0-9_-]{11}", town.live["video"]) and town.live["by"]
            assert town.live["url"] == f"https://www.youtube.com/watch?v={town.live['video']}"
        if town.events is not None:
            assert town.events["url"].startswith("https://") and town.events["name"]


def test_rovaniemi_keeps_todays_live_feeds() -> None:
    town = TOWNS["rovaniemi"]
    assert town.camera is not None and town.live is not None and town.airport is not None and town.station is not None
    assert (town.camera["id"], town.camera["preset"], town.camera["name"]) == (
        townnow.CAMERA["id"],
        townnow.CAMERA["preset"],
        townnow.CAMERA["name"],
    )
    assert town.road_weather == 14068 and townnow.ROAD_WEATHER.endswith(f"/{town.road_weather}/data")
    assert town.live["video"] == townnow.LIVE_TOWN["video"]
    assert town.airport["code"] == "RVN" and town.station["code"] == "ROI"
    assert (town.lat, town.lng) == (townnow.LAT, townnow.LNG)


def test_the_far_north_has_no_train_station_and_the_rail_towns_do() -> None:
    assert all(TOWNS[k].station is None for k in ("saariselka", "inari", "ivalo", "kilpisjarvi", "utsjoki"))
    codes = {k: (TOWNS[k].station or {}).get("code") for k in ("kemi", "tornio", "kemijarvi", "pello", "yllas", "levi")}
    assert codes == {"kemi": "KEM", "tornio": "TOR", "kemijarvi": "KJÄ", "pello": "PEL", "yllas": "KLI", "levi": "KLI"}


def test_fold_takes_accents_and_sami_letters_off() -> None:
    assert fold("Äkäslompolo") == "akaslompolo"
    assert fold("Soađegilli") == "soadegilli"
    assert fold("  Saariselkä,  INARI! ") == "saariselka inari"
