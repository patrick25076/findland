"""The towns of Finnish Lapland FindLand knows, and the live feeds near each: the nearest airport, the nearest train
station with passenger trains, a Fintraffic road camera and road weather station on a main road into the town, an FMI
weather station, an owner's own live camera and the town's events page (a link only).
Every id here was checked live on 4 Dec 2026: cameras and road weather stations in Digitraffic's station lists and
their data that day, train stations by their trains that day (rata.digitraffic.fi), FMI stations by their observations
that hour, YouTube streams by the owner's channel, a LIVE badge and YouTube's oEmbed (which refuses a video that may not
be embedded). Nothing found is None, never a guess. Town centres are OpenStreetMap's place nodes (ODbL); Rovaniemi
keeps townnow.py's.
"""

import difflib
import math
import re
import unicodedata
from dataclasses import dataclass
from typing import Any, Final

EARTH_KM: Final = 6371.0088
MAX_ASK: Final = 200  # a town name is never longer; the rest of a long text is not read
STATION_KM: Final = 150  # farther than this, a station is no way in: the far north comes by coach from Rovaniemi

# Finnish Lapland (the region's OpenStreetMap boundary, relation 1724359, rounded outwards to 0.1 degree).
LAPLAND: Final = {"south": 65.2, "north": 70.1, "west": 20.5, "east": 30.1}

# Statistics Finland's municipality codes (2026), for sources that list by municipality (Lipas, FMI warnings).
MUNICIPALITY_CODES: Final = {
    "Enontekiö": "047",
    "Inari": "148",
    "Kemi": "240",
    "Kemijärvi": "320",
    "Kittilä": "261",
    "Kolari": "273",
    "Muonio": "498",
    "Pelkosenniemi": "583",
    "Pello": "854",
    "Posio": "614",
    "Ranua": "683",
    "Rovaniemi": "698",
    "Salla": "732",
    "Sodankylä": "758",
    "Tornio": "851",
    "Utsjoki": "890",
}

# Airports with scheduled flights (positions from Wikidata). Enontekiö has winter flights only. `url`: the airport's own
# page on getting to and from it (buses, taxis), Finavia's, each answered 200 on 4 Dec 2026. Airport buses are not in
# the national timetable, so this page is the way in. Enontekiö left Finavia for the municipality in 2021 and has none.
_FINAVIA: Final = "https://www.finavia.fi/en/airports/{}/parking-access"
AIRPORTS: Final[dict[str, dict[str, Any]]] = {
    "RVN": {"name": "Rovaniemi Airport", "lat": 66.5617, "lng": 25.8308, "url": _FINAVIA.format("rovaniemi")},
    "KTT": {"name": "Kittilä Airport", "lat": 67.6986, "lng": 24.8481, "url": _FINAVIA.format("kittila")},
    "IVL": {"name": "Ivalo Airport", "lat": 68.6108, "lng": 27.4139, "url": _FINAVIA.format("ivalo")},
    "KEM": {"name": "Kemi-Tornio Airport", "lat": 65.7792, "lng": 24.5847, "url": _FINAVIA.format("kemi-tornio")},
    "ENF": {"name": "Enontekiö Airport", "lat": 68.3644, "lng": 23.4275, "url": None},
    "KAO": {"name": "Kuusamo Airport", "lat": 65.9903, "lng": 29.2319, "url": _FINAVIA.format("kuusamo")},
}

# The towns' FMI stations below that report snow depth (snow_aws), by FMI's own names with the plain word in English,
# checked on 4 Dec 2026. Ivalo, Kemi-Tornio and Enontekiö airports and Luosto send no snow depth.
FMI_SNOW: Final[dict[str, str]] = {
    "137190": "Rovaniemi airport",
    "101990": "Kittilä Pakatti",
    "102005": "Saariselkä resort",
    "102047": "Inari Kaamanen",
    "101932": "Sodankylä Tähtelä",
    "101851": "Tornio Kaakkuri",
    "101950": "Kemijärvi airfield",
    "106435": "Muonio Oustajärvi",
    "102016": "Kilpisjärvi village centre",
    "102035": "Utsjoki Kevo",
    "101959": "Salla village",
    "101873": "Ranua airfield",
    "101914": "Pello village",
}

# Train stations a visitor arrives at, with passenger trains on 4 Dec 2026 (Digitraffic short codes and positions):
# Rovaniemi and Kemi (Helsinki intercity and night trains), Tornio (Oulu to Haparanda), Kemijärvi, Kolari and Pello
# (night trains from Helsinki).
STATIONS: Final[dict[str, dict[str, Any]]] = {
    "ROI": {"name": "Rovaniemi", "lat": 66.4977, "lng": 25.7053},
    "KEM": {"name": "Kemi", "lat": 65.7367, "lng": 24.5743},
    "TOR": {"name": "Tornio", "lat": 65.8456, "lng": 24.1635},
    "KJÄ": {"name": "Kemijärvi", "lat": 66.7243, "lng": 27.4037},
    "KLI": {"name": "Kolari", "lat": 67.3487, "lng": 23.8363},
    "PEL": {"name": "Pello", "lat": 66.7847, "lng": 23.9934},
}

# Letters of Northern Sámi that Unicode does not split into a letter and an accent.
_SAMI: Final = str.maketrans({"đ": "d", "ŧ": "t", "ŋ": "n", "ʒ": "z", "ǯ": "z"})


@dataclass(frozen=True)
class Town:
    key: str
    name: str
    municipality: str
    lat: float
    lng: float
    aliases: tuple[str, ...]  # lower-case; Finnish, ASCII, Sámi and Swedish spellings, resort and village names
    airport: dict[str, Any] | None  # {"code", "name", "lat", "lng", "km"}
    station: dict[str, Any] | None  # {"code", "name", "km"}: Digitraffic short code
    camera: dict[str, Any] | None  # {"id", "preset", "name", "km"}: Fintraffic weathercam
    road_weather: int | None  # Fintraffic road weather station id
    fmi_station: str | None  # FMI fmisid
    live: dict[str, Any] | None  # {"video", "name", "by", "url"}: the owner's own YouTube stream
    events: dict[str, Any] | None  # {"name", "url"}: for a link only


def km_between(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance in km between two (lat, lng) points."""
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 2 * EARTH_KM * math.asin(math.sqrt(min(1.0, h)))


def fold(text: str) -> str:
    """Lower case, accents off (ä is a, đ is d), anything not a letter or digit a space: "Äkäslompolo" is "akaslompolo"."""
    flat = unicodedata.normalize("NFKD", text.casefold().translate(_SAMI))
    flat = "".join(c for c in flat if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^a-z0-9]+", " ", flat).split())


def in_lapland(lat: float, lng: float) -> bool:
    return LAPLAND["south"] <= lat <= LAPLAND["north"] and LAPLAND["west"] <= lng <= LAPLAND["east"]


def _airport(code: str, lat: float, lng: float) -> dict[str, Any]:
    a = AIRPORTS[code]
    return {"code": code, **a, "km": round(km_between((lat, lng), (a["lat"], a["lng"])))}


def _station(lat: float, lng: float) -> dict[str, Any] | None:
    code = min(STATIONS, key=lambda c: km_between((lat, lng), (STATIONS[c]["lat"], STATIONS[c]["lng"])))
    s = STATIONS[code]
    far = round(km_between((lat, lng), (s["lat"], s["lng"])))
    return {"code": code, "name": s["name"], "km": far} if far <= STATION_KM else None


def _town(key: str, name: str, municipality: str, lat: float, lng: float, airport: str, **rest: Any) -> Town:
    return Town(
        key=key,
        name=name,
        municipality=municipality,
        lat=lat,
        lng=lng,
        aliases=rest.get("aliases", ()),
        airport=_airport(airport, lat, lng),
        station=_station(lat, lng),
        camera=rest.get("camera"),
        road_weather=rest.get("road_weather"),
        fmi_station=rest.get("fmi_station"),
        live=rest.get("live"),
        events=rest.get("events"),
    )


def _cam(preset: str, name: str, km: float) -> dict[str, Any]:
    return {"id": preset[:6], "preset": preset, "name": name, "km": km}


def _events(name: str, url: str) -> dict[str, Any]:
    return {"name": name, "url": url}


LAPLAND_NORTH: Final = _events("Lapland North Destinations (Inari-Saariselkä)", "https://laplandnorth.fi/en/events/")
ENONTEKIO: Final = _events("Enontekiö Lapland", "https://enontekiolapland.com/en/events/")
REGION: Final = _events("Tapahtumien Lappi (all of Lapland)", "https://www.tapahtumienlappi.fi/fi-FI")

# Cameras: the nearest one on a main road into the town; the preset looks towards the town or its fell. Road weather:
# the nearest station within 30 km, where the town's road has none an airport's runway station (Kittilä, Ivalo).
# FMI: the nearest station reporting temperature, with snow depth when one close by has it.
_ALL: Final = (
    _town(
        "rovaniemi",
        "Rovaniemi",
        "Rovaniemi",
        66.5039,
        25.7294,
        "RVN",
        aliases=("roavvenjarga", "roavvenjárga", "santa claus village", "joulupukin pajakyla", "joulupukin pajakylä"),
        camera=_cam("C1456801", "Road 4 at Santa Claus Village, looking north", 4.5),
        road_weather=14068,
        fmi_station="137190",  # Rovaniemi airport, temperature and snow
        live={
            "video": "LfY3ThzoXlw",
            "name": "Santa Claus Village",
            "by": "City of Rovaniemi",
            "url": "https://www.youtube.com/watch?v=LfY3ThzoXlw",
        },
        events=_events("Visit Rovaniemi", "https://www.visitrovaniemi.fi/see-do/events/"),
    ),
    _town(
        "levi",
        "Levi",
        "Kittilä",
        67.8076,
        24.8056,
        "KTT",
        aliases=("kittila", "kittilä", "levi ski resort", "levitunturi", "sirkka"),
        camera=_cam("C1458301", "Road 79 at Kittilä airport, looking north towards Levi", 12.5),
        road_weather=19946,  # Kittilä airport, runway 34
        fmi_station="101990",  # Kittilä Pakatti, temperature and snow
        events=_events("Levi", "https://www.levi.fi/en/events/"),
    ),
    _town(
        "yllas",
        "Ylläs",
        "Kolari",
        67.6029,
        24.1516,
        "KTT",
        aliases=("ylläs", "akaslompolo", "äkäslompolo", "yllasjarvi", "ylläsjärvi", "yllastunturi", "yllästunturi", "kolari"),
        camera=_cam("C1450108", "Road 940 at Äkäslompolo, looking at Ylläs fell", 1.2),
        road_weather=14028,  # the Ylläs scenic road
        fmi_station="101990",  # Kittilä Pakatti, 34 km: none closer reports
        events=_events("Visit Ylläs", "https://yllas.fi/en/events/"),
    ),
    _town(
        "saariselka",
        "Saariselkä",
        "Inari",
        68.4214,
        27.4178,
        "IVL",
        aliases=("saariselkä", "suolocielgi", "suoločielgi", "kiilopaa", "kiilopää", "kaunispaa", "kaunispää"),
        camera=_cam("C1450402", "Road 4 at Kaunispää, looking south to Saariselkä", 3.3),
        road_weather=14003,
        fmi_station="102005",  # Saariselkä resort, temperature and snow
        live={
            "video": "dmGI0CZqD_c",
            "name": "Saariselkä ski track",
            "by": "Lapland North Destinations",
            "url": "https://www.youtube.com/watch?v=dmGI0CZqD_c",
        },
        events=LAPLAND_NORTH,
    ),
    _town(
        "inari",
        "Inari",
        "Inari",
        68.9062,
        27.0261,
        "IVL",
        aliases=("anar", "anár", "enare"),
        camera=_cam("C1454101", "Road 4 at Uruvaara, looking towards Inari village", 2.2),
        road_weather=12092,
        fmi_station="102047",  # Kaamanen, 28 km: none closer reports; temperature and snow
        events=LAPLAND_NORTH,
    ),
    _town(
        "ivalo",
        "Ivalo",
        "Inari",
        68.6588,
        27.5348,
        "IVL",
        aliases=("avvil",),
        camera=_cam("C1450401", "Road 4 at Kaunispää, Saariselkä, looking north towards Ivalo", 23.6),
        road_weather=19907,  # Ivalo airport, runway 22
        fmi_station="102033",  # Ivalo airport
        events=LAPLAND_NORTH,
    ),
    _town(
        "luosto",
        "Luosto",
        "Sodankylä",
        67.1583,
        26.9183,
        "RVN",
        aliases=("luostotunturi",),
        camera=_cam("C1453601", "Road 962 at Luosto", 0.1),
        road_weather=14043,  # on the same road at Pyhä, 18 km
        fmi_station="101939",
        events=_events("Luosto", "https://www.luosto.fi/en/events-activities"),
    ),
    _town(
        "pyha",
        "Pyhä",
        "Pelkosenniemi",
        67.019,
        27.2518,
        "RVN",
        aliases=("pyhä", "pyhatunturi", "pyhätunturi", "pelkosenniemi"),
        camera=_cam("C1454601", "Road 962 at Pyhätunturi, looking towards Pyhä", 3.0),
        road_weather=14043,
        fmi_station="101939",  # Luosto, 20 km
        events=_events("Pyhä", "https://www.pyha.fi/en/events"),
    ),
    _town(
        "sodankyla",
        "Sodankylä",
        "Sodankylä",
        67.419,
        26.5902,
        "KTT",
        aliases=("sodankylä", "soadegilli", "soađegilli"),
        camera=_cam("C1853409", "Road 4 at Petäjämaa, south of Sodankylä, looking south", 6.4),
        road_weather=18006,
        fmi_station="101932",  # Tähtelä, temperature and snow
        events=_events("Sodankylä", "https://www.sodankyla.fi/en/leisure-and-well-being/events-in-sodankyla/"),
    ),
    _town(
        "kemi",
        "Kemi",
        "Kemi",
        65.7333,
        24.5667,
        "KEM",
        camera=_cam("C1455801", "Road 4 at Etelänväylä, looking into Kemi", 1.0),
        road_weather=14036,
        fmi_station="101840",  # Kemi-Tornio airport
        events=_events("City of Kemi", "https://www.kemi.fi/tapahtumat/"),
    ),
    _town(
        "tornio",
        "Tornio",
        "Tornio",
        65.8458,
        24.1464,
        "KEM",
        aliases=("tornea", "torneå"),
        camera=_cam("C1451701", "Road 29 into Tornio, looking towards Tornio", 2.7),
        road_weather=14023,
        fmi_station="101851",  # Kaakkuri, temperature and snow
        events=_events("Haparanda Tornio", "https://events.haparandatornio.com/en-FI"),
    ),
    _town(
        "kemijarvi",
        "Kemijärvi",
        "Kemijärvi",
        66.7161,
        27.4334,
        "RVN",
        aliases=("kemijärvi",),
        camera=_cam("C1453401", "Road 82 at Hyypiö, looking east towards Kemijärvi", 21.1),
        road_weather=None,  # the nearest, 14013 on road 82, is 35 km out
        fmi_station="101950",  # Kemijärvi airfield, temperature and snow
        events=_events("City of Kemijärvi", "https://kemijarvi.fi/tapahtumat/"),
    ),
    _town(
        "muonio",
        "Muonio",
        "Muonio",
        67.9593,
        23.6774,
        "ENF",  # the nearest; Kittilä (KTT, 57 km) has flights all year
        aliases=("olos",),
        camera=_cam("C1457508", "Road 21 at Muonio, the river view", 0.5),
        road_weather=14049,
        fmi_station="106435",  # Oustajärvi, temperature and snow
        events=_events("Municipality of Muonio", "https://www.muonio.fi/tapahtumat.html"),
    ),
    _town(
        "hetta",
        "Hetta",
        "Enontekiö",
        68.3855,
        23.6438,
        "ENF",
        aliases=("enontekio", "enontekiö", "enontekis", "heahtta", "heahttá", "eanodat"),
        camera=_cam("C1453202", "Road 93 at Leppäjärvi, looking towards Hetta", 19.7),
        road_weather=14042,  # road 21 at Palojoensuu, 26 km
        fmi_station="101976",  # Enontekiö airport
        events=ENONTEKIO,
    ),
    _town(
        "kilpisjarvi",
        "Kilpisjärvi",
        "Enontekiö",
        69.0166,
        20.8732,
        "ENF",
        aliases=("kilpisjärvi", "gilbbesjavri", "gilbbesjávri", "saana"),
        camera=_cam("C1453508", "Road 21 at Kilpisjärvi, looking at Saana fell", 0.0),
        road_weather=14054,
        fmi_station="102016",  # the village centre, temperature and snow
        events=ENONTEKIO,
    ),
    _town(
        "utsjoki",
        "Utsjoki",
        "Utsjoki",
        69.9076,
        27.0252,
        "IVL",
        aliases=("ohcejohka",),
        camera=_cam("C1459401", "Road 970 at Nuvvus on the Teno, looking towards Utsjoki", 33.3),
        road_weather=None,  # the only one near, 15006, sends nothing
        fmi_station="102035",  # Kevo, temperature and snow
        events=_events("Municipality of Utsjoki", "https://www.utsjoki.fi/vapaa-aika-ja-hyvinvointi/tapahtumakalenteri-2/"),
    ),
    _town(
        "salla",
        "Salla",
        "Salla",
        66.8319,
        28.6669,
        "KAO",
        aliases=("sallatunturi",),
        camera=_cam("C1454301", "Road 950 at Salla fell, looking towards Salla", 9.3),
        road_weather=14061,  # road 965 at Kotala, 25 km
        fmi_station="101959",  # Salla village, temperature and snow
        events=_events("Visit Salla", "https://www.visitsalla.fi/en/find-activities/events/"),
    ),
    _town(
        "ranua",
        "Ranua",
        "Ranua",
        65.9277,
        26.5131,
        "RVN",
        camera=_cam("C1457102", "Road 78 at Portimo, looking south towards Ranua", 21.9),
        road_weather=14046,
        fmi_station="101873",  # Ranua airfield, temperature and snow
        events=_events("Municipality of Ranua", "https://ranua.fi/tapahtumat/"),
    ),
    _town(
        "pello",
        "Pello",
        "Pello",
        66.7747,
        23.9677,
        "RVN",
        camera=_cam("C1454202", "Road 21 at Havelanpää, looking south towards Pello", 5.8),
        road_weather=14011,  # road 21 at Kivilaki, 26 km
        fmi_station="101914",  # Pello village, temperature and snow
        events=REGION,
    ),
    _town(
        "posio",
        "Posio",
        "Posio",
        66.1093,
        28.1651,
        "KAO",
        camera=_cam("C1457902", "Road 81 at Mourusalmi, looking towards Posio", 11.5),
        road_weather=14055,
        fmi_station=None,  # no FMI station within 40 km reports temperature
        events=REGION,
    ),
)
TOWNS: Final[dict[str, Town]] = {t.key: t for t in _ALL}

# Every spelling of every town, folded, to its key.
_NAMES: Final[dict[str, str]] = {fold(n): t.key for t in _ALL for n in (t.key, t.name, *t.aliases)}


def town_of(text: str | None) -> Town | None:
    """The town a few words name ("Levi", "akaslompolo", "Saariselkä, Inari"), in any case, with or without accents.
    None for no town, or for two towns ("Rovaniemi to Levi"). A village and its municipality name one place: the
    village ("Luosto, Sodankylä" is Luosto)."""
    if not isinstance(text, str):
        return None
    words = fold(text[:MAX_ASK])
    if not words:
        return None
    if words in _NAMES:
        return TOWNS[_NAMES[words]]
    close = difflib.get_close_matches(words, list(_NAMES), n=1, cutoff=0.85)  # "Rovanemi", "Saariselka" typed fast
    if close and len(words) >= 4:
        return TOWNS[_NAMES[close[0]]]
    padded = f" {words} "
    found = {key for name, key in _NAMES.items() if f" {name} " in padded}
    names = {key: {fold(n) for n in (TOWNS[key].name, *TOWNS[key].aliases)} for key in found}
    found -= {b for a in found for b in found if a != b and fold(TOWNS[a].municipality) in names[b]}
    return TOWNS[found.pop()] if len(found) == 1 else None


def nearest(lat: float, lng: float) -> Town:
    """The registered town closest to a point, as the crow flies."""
    return min(_ALL, key=lambda t: km_between((lat, lng), (t.lat, t.lng)))
