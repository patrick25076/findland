"""Sights near a point: museums, churches, bridges, monuments, viewpoints, parks and nature sights, from Wikidata (CC0)
through its query service, nearest first. A photo comes from Wikimedia Commons only when its own licence lets anyone
reuse it with a credit (CC0, public domain, CC BY, CC BY-SA), and the card credits it: author and licence.
Rules: nothing about a person is sent, only a point. Every outside value is untrusted: names are one plain line of at
most 80 characters, links are checked against the sites they must be on. Fail-soft: a slow or broken query service
is `None`, never an error; a broken Commons leaves the photos out. Answers are kept 6 hours per point (rounded to
about 100 m), photos 6 hours per file. At most two outside calls per ask, within one `timeout`, one log line each.
The query service allows 5 queries at once per address: this process sends at most 2, and after a 429 it asks nothing
until the Retry-After has passed. A position Wikidata has wrong is put right from CORRECTIONS.
"""

import asyncio
import contextlib
import email.utils
import html
import math
import re
import time
import unicodedata
from datetime import UTC, datetime
from typing import Any, Final, Protocol
from urllib.parse import quote, unquote

import httpx

from findland_mcp.limits import Cache
from findland_mcp.log import emit
from findland_mcp.towns import km_between

SIGHTS_SOURCE: Final = {
    "name": "Wikidata and Wikimedia Commons",
    "url": "https://www.wikidata.org/",
    "licence": "Wikidata CC0. Each photo under its own licence, credited on the card.",
}
SPARQL_URL: Final = "https://query.wikidata.org/sparql"
COMMONS_URL: Final = "https://commons.wikimedia.org/w/api.php"
USER_AGENT: Final = "findland-mcp/0.1 (https://findland.app)"
MAX_BODY: Final = 2_000_000
NAME_MAX: Final = 80
AUTHOR_MAX: Final = 80
KEEP: Final = 6 * 3600  # seconds
MIN_PHOTO_WAIT: Final = 0.5  # seconds left of `timeout` below which the photos are not asked for
AT_ONCE: Final = 2  # queries this process sends to the query service at the same time (it allows 5 per address)
MAX_PAUSE: Final = 3600.0  # the longest Retry-After honoured, in seconds

# Positions Wikidata has wrong, by item, put right after its answer is read. Santa Park (Q2539704): Wikidata places it
# at Santa Claus Village; its cave is in Syväsenvaara, about 2 km away. The position is OpenStreetMap's way 995444702
# (© OpenStreetMap contributors, ODbL 1.0), read once through Nominatim on 4 Dec 2026.
CORRECTIONS: Final[dict[str, tuple[float, float]]] = {"Q2539704": (66.53925, 25.79719)}

# What counts as a sight: an item that is an instance of one of these classes or of a subclass of one. The first one
# in this order names its kind on the card (Arktikum is a science centre before it is a museum).
KINDS: Final = {
    "Q108325": "chapel",
    "Q16970": "church",  # church building
    "Q1707610": "war cemetery",
    "Q3499307": "science centre",
    "Q33506": "museum",
    "Q43501": "zoo",
    "Q194195": "theme park",  # amusement park, and theme park under it
    "Q130003": "ski resort",
    "Q1329623": "culture centre",
    "Q1060829": "concert hall",
    "Q24354": "theatre",  # theatre building
    "Q856584": "library",  # library building: Aalto's library in Rovaniemi
    "Q23413": "castle",
    "Q1785071": "fort",
    "Q12280": "bridge",
    "Q1440300": "observation tower",
    "Q6017969": "viewpoint",  # scenic viewpoint
    "Q4989906": "monument",
    "Q5003624": "memorial",
    "Q860861": "sculpture",
    "Q46169": "national park",
    "Q179049": "nature reserve",
    "Q1107656": "garden",
    "Q22698": "park",
    "Q34038": "waterfall",
    "Q695793": "rapids",
    "Q372934": "boulder",  # glacial erratic
    "Q35509": "cave",
    "Q8502": "fell",  # mountain
    "Q54050": "hill",
    "Q839954": "archaeological site",
    "Q1081138": "historic site",
    "Q2319498": "landmark",  # architectural landmark
    "Q570116": "sight",  # tourist attraction
}
# Lapland has hundreds of named hills: only those with an English or Finnish Wikipedia article are sights.
HILLS: Final = ("Q54050", "Q8502")
# Never a sight, whatever else it is: businesses that sell (an ice hotel is a hotel), streets, areas and stops.
# Not "business" itself: Santa Claus Village and Santa Park are amusement parks, which Wikidata files under business.
SKIP: Final = ("Q27686", "Q11707", "Q213441", "Q11315", "Q783794", "Q79007", "Q56061", "Q548662", "Q55488")

QUERY: Final = """SELECT ?item (MIN(?d) AS ?dist) (SAMPLE(?loc) AS ?coord) (SAMPLE(?en) AS ?label_en)
  (SAMPLE(?fi) AS ?label_fi) (SAMPLE(?enwp) AS ?wikipedia) (SAMPLE(?img) AS ?image)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?root), "entity/"); separator=" ") AS ?kinds) WHERE {
  hint:Query hint:optimizer "None" .
  SERVICE wikibase:around { ?item wdt:P625 ?loc .
    bd:serviceParam wikibase:center "Point(%(lng).3f %(lat).3f)"^^geo:wktLiteral .
    bd:serviceParam wikibase:radius "%(km).1f" . bd:serviceParam wikibase:distance ?d . }
  ?item wdt:P31 ?class .
  ?class wdt:P279* ?root .
  FILTER(?root IN (%(roots)s))
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item rdfs:label ?fi FILTER(LANG(?fi) = "fi") }
  FILTER(BOUND(?en) || BOUND(?fi))
  OPTIONAL { ?enwp schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
  OPTIONAL { ?fiwp schema:about ?item ; schema:isPartOf <https://fi.wikipedia.org/> }
  FILTER(?root NOT IN (%(hills)s) || BOUND(?enwp) || BOUND(?fiwp))
  OPTIONAL { ?item wdt:P18 ?img }
} GROUP BY ?item HAVING(SUM(IF(?root IN (%(skip)s), 1, 0)) = 0) ORDER BY ?dist LIMIT %(rows)d"""

ITEM: Final = re.compile(r"http://www\.wikidata\.org/entity/(Q[1-9][0-9]{0,11})")
POINT: Final = re.compile(r"Point\((-?[0-9]{1,3}(?:\.[0-9]{1,15})?) (-?[0-9]{1,2}(?:\.[0-9]{1,15})?)\)")
FILE_PATH: Final = "http://commons.wikimedia.org/wiki/Special:FilePath/"
SAFE: Final = "/_-.,()!~*:;@$&+="  # kept as they are in a checked link; everything else is percent-encoded
WIKIPEDIA: Final = re.compile(r"https://en\.wikipedia\.org/wiki/[A-Za-z0-9%/_.,()!~*:;@$&+=-]{1,300}")
THUMB: Final = re.compile(
    r"https://upload\.wikimedia\.org/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/[A-Za-z0-9%/_.,()!~*:;@$&+=-]{1,500}"
)
PAGE: Final = re.compile(r"https://commons\.wikimedia\.org/wiki/File:[A-Za-z0-9%/_.,()!~*:;@$&+=-]{1,400}")
# Reuse with a credit, nothing more: no NC, no ND, no GFDL-only, no fair use.
REUSABLE: Final = re.compile(r"(?:CC0(?: 1\.0)?|Public domain|CC BY(?:-SA)? [1-4]\.[0-5](?: [A-Za-z]{2,3})?)", re.IGNORECASE)
TAG: Final = re.compile(r"<[^>]*>")


def clean(text: object, limit: int) -> str:
    """Untrusted text as one plain line: control and format characters dropped, spaces collapsed, cut to `limit`."""
    if not isinstance(text, str):
        return ""
    kept = "".join(" " if ch.isspace() else ch for ch in text if ch.isspace() or not unicodedata.category(ch).startswith("C"))
    line = " ".join(kept.split())
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


def link(url: object, pattern: re.Pattern[str]) -> str | None:
    """A link from outside, its query and fragment dropped and its path percent-encoded one way, kept only when it is
    on the site `pattern` names."""
    if not isinstance(url, str) or len(url) > 1000:
        return None
    head, sep, tail = url.split("?")[0].split("#")[0].partition("://")
    host, _, path = tail.partition("/")
    out = f"{head}{sep}{host}/{quote(unquote(path), safe=SAFE)}"
    return out if pattern.fullmatch(out) else None


def value(binding: object, name: str) -> str | None:
    cell = binding.get(name) if isinstance(binding, dict) else None
    v = cell.get("value") if isinstance(cell, dict) else None
    return v if isinstance(v, str) else None


def file_title(image: object) -> str | None:
    """Wikidata's photo (P18), a Commons Special:FilePath link, as the file's title ("File:Arktikum.jpg")."""
    if not isinstance(image, str) or not image.startswith(FILE_PATH) or len(image) > 600:
        return None
    name = unquote(image[len(FILE_PATH) :])
    if not name or len(name) > 240 or any(ch in name for ch in "|#<>[]{}/") or clean(name, 240) != name:
        return None
    return f"File:{name}"


def sights_view(raw: object) -> list[dict[str, Any]] | None:
    """The query service's rows as sights, nearest first: name (English, else Finnish), kind, position, distance and
    links. `_file` is the Commons file of its photo, for `photos_view`. None when the answer is not a query result."""
    results = raw.get("results") if isinstance(raw, dict) else None
    rows = results.get("bindings") if isinstance(results, dict) else None
    if not isinstance(rows, list):
        return None
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for b in rows:
        item = ITEM.fullmatch(value(b, "item") or "")
        name = clean(value(b, "label_en"), NAME_MAX) or clean(value(b, "label_fi"), NAME_MAX)
        point = POINT.fullmatch(value(b, "coord") or "")
        try:
            km = float(value(b, "dist") or "nan")
        except ValueError:
            continue
        if not item or not name or not point or not math.isfinite(km) or km < 0 or item.group(1) in seen:
            continue
        lng, lat = float(point.group(1)), float(point.group(2))
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            continue
        seen.add(item.group(1))
        roots = set((value(b, "kinds") or "").split())
        out.append(
            {
                "name": name,
                "kind": next((word for q, word in KINDS.items() if q in roots), None),
                "lat": round(lat, 5),
                "lng": round(lng, 5),
                "km": round(km, 1),
                "wikipedia": link(value(b, "wikipedia"), WIKIPEDIA),
                "wikidata": f"https://www.wikidata.org/wiki/{item.group(1)}",
                "_file": file_title(value(b, "image")),
                "_sort": km,
            }
        )
    out.sort(key=lambda s: s.pop("_sort"))
    return out


def corrected(sights: list[dict[str, Any]], lat: float, lng: float) -> list[dict[str, Any]]:
    """The sights with CORRECTIONS applied: the right position, its distance from the asked point, nearest first again."""
    out = []
    for s in sights:
        right = CORRECTIONS.get(str(s.get("wikidata") or "").rsplit("/", 1)[-1])
        out.append({**s, "lat": right[0], "lng": right[1], "km": round(km_between((lat, lng), right), 1)} if right else s)
    return sorted(out, key=lambda s: float(s["km"]))


def retry_after(value: str | None) -> float:
    """Seconds to wait from a Retry-After header (a number of seconds or an HTTP date), 0 to MAX_PAUSE; 0 when unreadable."""
    text = (value or "").strip()
    if text.isdigit():
        return min(MAX_PAUSE, float(text))
    try:
        seconds = (email.utils.parsedate_to_datetime(text) - datetime.now(UTC)).total_seconds()
    except (TypeError, ValueError):
        return 0.0
    return min(MAX_PAUSE, max(0.0, seconds))


def reusable(licence: str) -> bool:
    """True for CC0, public domain, CC BY x and CC BY-SA x: anyone may reuse the photo, with a credit."""
    return bool(REUSABLE.fullmatch(licence))


def photos_view(raw: object) -> dict[str, dict[str, str] | None]:
    """Commons' answer as {file title: photo or None}. A photo is kept only with a reusable licence, a named author, a
    thumbnail on upload.wikimedia.org and its page on Commons; the thumbnail Commons hands out on thumb.wikimedia.org
    is the same file on upload.wikimedia.org."""
    query = raw.get("query") if isinstance(raw, dict) else None
    pages = query.get("pages") if isinstance(query, dict) else None
    pages = list(pages.values()) if isinstance(pages, dict) else pages
    out: dict[str, dict[str, str] | None] = {}
    for page in pages if isinstance(pages, list) else []:
        title = page.get("title") if isinstance(page, dict) else None
        if not isinstance(title, str):
            continue
        out[title] = None
        info = page.get("imageinfo")
        first = info[0] if isinstance(info, list) and info and isinstance(info[0], dict) else {}
        meta = first.get("extmetadata") if isinstance(first.get("extmetadata"), dict) else {}
        licence = clean(value(meta, "LicenseShortName"), 40)
        author = clean(html.unescape(TAG.sub(" ", value(meta, "Artist") or "")), AUTHOR_MAX)
        thumb = first.get("thumburl")
        if isinstance(thumb, str) and thumb.startswith("https://thumb.wikimedia.org/"):
            thumb = "https://upload.wikimedia.org/" + thumb[len("https://thumb.wikimedia.org/") :]
        url, where = link(thumb, THUMB), link(first.get("descriptionurl"), PAGE)
        if reusable(licence) and author and url and where:
            out[title] = {"url": url, "author": author, "licence": licence, "page": where}
    normalized = query.get("normalized") if isinstance(query, dict) else None
    for n in normalized if isinstance(normalized, list) else []:
        if isinstance(n, dict) and isinstance(n.get("from"), str) and isinstance(n.get("to"), str):
            out[n["from"]] = out.get(n["to"])
    return out


def query(lat: float, lng: float, km: float, rows: int) -> str:
    def ids(qs: Any) -> str:
        return ", ".join(f"wd:{q}" for q in qs)

    return QUERY % {"lat": lat, "lng": lng, "km": km, "rows": rows, "roots": ids([*KINDS, *SKIP]), "hills": ids(HILLS), "skip": ids(SKIP)}


def spot(lat: float, lng: float, km: float, limit: int) -> tuple[float, float, float, int] | None:
    """The asked point rounded to 3 decimals (about 100 m), the radius clamped to 0.5 to 50 km and the count to 1 to
    20. None for a point that is not on the map."""
    try:
        lat, lng, km = float(lat), float(lng), float(km)
        limit = int(limit)
    except (TypeError, ValueError):
        return None
    if not all(math.isfinite(v) for v in (lat, lng, km)) or not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    return round(lat, 3), round(lng, 3), min(50.0, max(0.5, km)), min(20, max(1, limit))


class Sights(Protocol):
    async def near(self, lat: float, lng: float, km: float = 25, limit: int = 8) -> dict[str, Any] | None: ...


class Wikidata:
    """Wikidata's query service and Commons over HTTP: one query for the sights, one batched ask for their photos."""

    def __init__(self, *, timeout: float = 8.0, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.timeout = timeout
        headers = {"accept-encoding": "gzip", "user-agent": USER_AGENT}
        self._client = httpx.AsyncClient(transport=transport, headers=headers, follow_redirects=False)
        self._sights: Cache[list[dict[str, Any]]] = Cache(seconds=KEEP, size=64)
        self._photos: Cache[dict[str, str] | None] = Cache(seconds=KEEP, size=1024)
        self._at_once = asyncio.Semaphore(AT_ONCE)
        self._quiet_until = 0.0  # after a 429 the query service is not asked again before this (monotonic)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def near(self, lat: float, lng: float, km: float = 25, limit: int = 8) -> dict[str, Any] | None:
        asked = spot(lat, lng, km, limit)
        if asked is None:
            return None
        lat, lng, km, limit = asked
        deadline = time.monotonic() + self.timeout
        key = f"{lat:.3f},{lng:.3f},{km:.1f},{limit}"
        found, sights = self._sights.get(key)
        if not found or sights is None:
            params = {"query": query(lat, lng, km, limit + 4), "format": "json"}
            headers = {"accept": "application/sparql-results+json"}
            sights = sights_view(await self._get("wikidata", "sights", SPARQL_URL, params, self.timeout, headers))
            if sights is None:
                return None
            sights = corrected(sights, lat, lng)[:limit]
            self._sights.put(key, sights)
        titles = list(dict.fromkeys(s["_file"] for s in sights if s["_file"] and not self._photos.get(s["_file"])[0]))
        left = deadline - time.monotonic()
        if titles and left >= MIN_PHOTO_WAIT:
            params = {
                "action": "query",
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "iiextmetadatafilter": "LicenseShortName|Artist",
                "iiurlwidth": "640",
                "titles": "|".join(titles),
                "format": "json",
                "formatversion": "2",
            }
            got = await self._get("commons", "photos", COMMONS_URL, params, left)
            if got is not None:
                photos = photos_view(got)
                for t in titles:
                    self._photos.put(t, photos.get(t))
        out: list[dict[str, Any]] = []
        for s in sights:
            photo = self._photos.get(s["_file"])[1] if s["_file"] else None
            out.append({**{k: v for k, v in s.items() if k != "_file"}, "photo": photo})
        return {"sights": out, "source": SIGHTS_SOURCE}

    async def _get(
        self, service: str, what: str, url: str, params: dict[str, str], seconds: float, headers: dict[str, str] | None = None
    ) -> Any:
        started, outcome = time.monotonic(), "ok"
        query_service = url == SPARQL_URL
        try:
            if query_service and started < self._quiet_until:
                outcome = "waiting for Retry-After"  # nothing is sent
                return None
            gate = self._at_once if query_service else contextlib.nullcontext()
            async with asyncio.timeout(seconds), gate:
                resp = await self._client.get(url, params=params, headers=headers, timeout=seconds)
            if resp.status_code == 429 and query_service:
                self._quiet_until = time.monotonic() + retry_after(resp.headers.get("retry-after"))
            if resp.status_code >= 400:
                outcome = f"HTTP {resp.status_code}"
                return None
            if len(resp.content) > MAX_BODY:
                outcome = "too big"
                return None
            return resp.json()
        except (httpx.HTTPError, TimeoutError, ValueError) as e:
            outcome = type(e).__name__
            return None
        finally:
            emit("live.call", {"service": service, "tool": what, "ms": round((time.monotonic() - started) * 1000), "outcome": outcome})


def _photo(path: str, file: str, author: str, licence: str) -> dict[str, str]:
    return {
        "url": f"https://upload.wikimedia.org/wikipedia/commons/thumb/{path}/{file}/960px-{file}",
        "author": author,
        "licence": licence,
        "page": f"https://commons.wikimedia.org/wiki/File:{file}",
    }


def _sight(
    name: str, kind: str, lat: float, lng: float, km: float, wiki: str | None, q: str, photo: dict[str, str] | None
) -> dict[str, Any]:
    wikipedia = f"https://en.wikipedia.org/wiki/{wiki}" if wiki else None
    return {
        "name": name,
        "kind": kind,
        "lat": lat,
        "lng": lng,
        "km": km,
        "wikipedia": wikipedia,
        "wikidata": f"https://www.wikidata.org/wiki/{q}",
        "photo": photo,
    }


SAMPLE: Final = [
    _sight("Jätkänpatsas", "sculpture", 66.50409, 25.73849, 0.4, None, "Q11868398", None),
    _sight(
        "Arktikum Science Museum",
        "science centre",
        66.5076,
        25.72541,
        0.4,
        "Arktikum",
        "Q673871",
        _photo("9/98", "Rovaniemi_Arktikum_1.jpg", "Clemensfranz", "CC BY 3.0"),
    ),
    _sight(
        "Korundi House of Culture",
        "culture centre",
        66.5015,
        25.71928,
        0.5,
        None,
        "Q11872711",
        _photo("e/ef", "0427_Korundi_urheilukadulta_1.jpg", "Rovaniemen taidemuseo / Arto Liiti", "CC BY-SA 3.0"),
    ),
    _sight("Ounaskoski", "rapids", 66.50068, 25.73968, 0.6, None, "Q142261120", None),
    _sight(
        "Jätkänkynttilä",
        "bridge",
        66.50278,
        25.74319,
        0.6,
        None,
        "Q4539592",
        _photo("f/f7", "J%C3%A4tk%C3%A4nkynttil%C3%A4_Bridge_3.jpg", "kallerna", "CC BY-SA 4.0"),
    ),
    _sight(
        "Pilke House",
        "science centre",
        66.5111,
        25.7314,
        0.8,
        "Pilke_House",
        "Q11897467",
        _photo("1/16", "SciencecentrePilke.jpg", "Tiedekeskus Pilke", "CC BY-SA 3.0"),
    ),
    _sight(
        "Ounasvaara",
        "hill",
        66.50722,
        25.7825,
        2.4,
        None,
        "Q1540312",
        _photo("e/ea", "Rovaniemi_3585_adjusted.jpg", "Mikko Holck Colors adjusted by User:Skies", "CC BY-SA 3.0"),
    ),
    _sight(
        "Santa Claus Village",
        "theme park",
        66.54354,
        25.84651,
        6.8,
        "Santa_Claus_Village",
        "Q135379",
        _photo("b/ba", "Santa_Land_Rovaniemi_Arctic_Circle1.jpg", "Tom Corser", "CC BY-SA 3.0"),
    ),
]


class FakeSights:
    """Rovaniemi's centre as Wikidata and Commons answered it on 4 Dec 2026, for the preview and tests."""

    async def near(self, lat: float, lng: float, km: float = 25, limit: int = 8) -> dict[str, Any] | None:
        asked = spot(lat, lng, km, limit)
        if asked is None:
            return None
        return {"sights": [{**s} for s in SAMPLE if s["km"] <= asked[2]][: asked[3]], "source": SIGHTS_SOURCE}
