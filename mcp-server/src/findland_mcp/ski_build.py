"""One-off build of data/ski_lapland.json, the summary findland_mcp.ski reads: the ski areas of Finnish Lapland with
their runs by difficulty, downhill and cross-country km, longest run, lifts by type and up to 12 points for a map.

Data: © OpenStreetMap contributors, OpenSkiMap.org (https://openskimap.org/), under the Open Database Licence (ODbL)
1.0 (https://opendatacommons.org/licenses/odbl/1-0/). The summary is a derived database: it keeps that credit and
notice in its "source" key, stays under ODbL, and anyone can remake it with this script.

Run from mcp-server/: `uv run python -m findland_mcp.ski_build [--keep] [folder]`. It downloads OpenSkiMap's three
world files (ski areas, runs, lifts; about 300 MB gzipped, kept gzipped on disk) into `folder` (default: a new temp
folder; a file already there is reused), reads them one feature at a time, keeps what lies in Finland inside the Lapland
box, writes the summary and deletes the downloads unless --keep. The server never runs this.

How OpenSkiMap's areas become the areas in the summary:
- An area counts when it lies in Finland with its centre in the box, has a name, and has a downhill run or a lift.
- Areas that share a skimap.org resort id or a website are one area: OpenSkiMap holds Ylläs, Saariselkä and Ounasvaara
  as several areas each. Their other names stay as "aka", for matching ("Ylläs Ski Resort, Äkäslompolo").
- An area carrying two skimap.org ids spans two resorts (the polygon OpenStreetMap names "Levi" holds Ylläs's lifts,
  "Pyhätunturi - Luosto" holds both fells), so it is not an area itself. Its runs and lifts, those in an unnamed area,
  in an area without downhill runs or lifts, or in none, go to the nearest area within 5 km (cross-country trails:
  10 km), or nowhere.
- Runs are mapped lines; piste outlines (polygons) are left out, they repeat the lines. A run is one mapped segment.
- NAMES gives some areas the name people use; the longest run and the map points skip transfer routes (CONNECTOR).
"""

import gzip
import json
import re
import sys
import tempfile
from collections import Counter, defaultdict
from collections.abc import Iterable, Iterator, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import IO, Any, Final

import httpx

from findland_mcp.ski import DIFFICULTIES, SKI_SOURCE, clean, fold, km_between, name_rank, number

BASE_URL: Final = "https://tiles.openskimap.org/geojson/"
FILES: Final = ("ski_areas", "runs", "lifts")
OUT: Final = Path(__file__).parent / "data" / "ski_lapland.json"
SOUTH: Final = 65.5
NORTH: Final = 70.1
WEST: Final = 20.5
EAST: Final = 30.0
COUNTRY: Final = "FI"
ORPHAN_KM: Final = 5.0  # a run or lift in no named area joins the nearest area this close
NORDIC_KM: Final = 10.0  # a cross-country trail in no named area joins the nearest area this close
POINTS: Final = 12
LIFT_POINTS: Final = 5  # of the 12 points, at most this many lifts while there are runs to show
GONE: Final = frozenset({"abandoned", "disused", "proposed", "planned"})
GRADES: Final = {d: d for d in DIFFICULTIES} | {"extreme": "expert"}
SOURCE: Final = {
    **SKI_SOURCE,
    "attribution": "© OpenStreetMap contributors, OpenSkiMap.org",
    "notice": (
        "Contains information from OpenSkiMap (https://openskimap.org/), built from OpenStreetMap "
        "(https://www.openstreetmap.org/copyright), which is made available here under the Open Database License (ODbL) 1.0: "
        "https://opendatacommons.org/licenses/odbl/1-0/"
    ),
    "made": "Summarised by findland_mcp/ski_build.py from tiles.openskimap.org/geojson (ski_areas, runs, lifts).",
}
# Names OpenStreetMap has without their letters, or with a long double name, shown as people write them.
NAMES: Final = {
    "Hiihtokeskus Luosto-Ski": "Luosto",
    "Iso-Syote": "Iso-Syöte",
    "Kiririnteet, Kiri slopes": "Kiri",
    "Levin hiihtokeskus, Levi Ski Resort": "Levi",
    "Olos Ski Resort": "Olos",
    "Ounasvaara Ski Resort": "Ounasvaara",
    "Pallas Ski Resort, Hiihtokeskus Pallas": "Pallas",
    "Pikku-Syote": "Pikku-Syöte",
    "Pyhä Ski Resort": "Pyhä",
    "Ritavalkean laskettelurinne": "Ritavalkea",
    "Rukatunturi, Ruka": "Ruka",
    "Saariselka": "Saariselkä",
    "Salla Ski Resort": "Salla",
    "Ylläs Ski Resort, Ylläsjärvi": "Ylläs",
}
CONNECTOR: Final = re.compile(r"siirtym|yhdys|connect|off-piste", re.IGNORECASE)  # transfer routes, not runs
FEATURES_START: Final = re.compile(r'"features"\s*:\s*\[')
BETWEEN: Final = re.compile(r"[\s,]*")
CHUNK: Final = 1 << 20
MAX_FEATURE: Final = 64 << 20  # the biggest world feature (a long cross-country network) is a few MB


def features(stream: IO[str], chunk: int = CHUNK) -> Iterator[dict[str, Any]]:
    """The features of a GeoJSON FeatureCollection, read piece by piece so a 2 GB file never sits in memory: the text
    up to the "features" array is skipped, then each feature is decoded on its own."""
    decoder = json.JSONDecoder()
    buf = ""
    while (m := FEATURES_START.search(buf)) is None:
        more = stream.read(chunk)
        if not more:
            return
        buf = buf[-32:] + more
    buf, pos = buf[m.end() :], 0
    while True:
        gap = BETWEEN.match(buf, pos)
        pos = gap.end() if gap else pos
        if buf.startswith("]", pos):
            return
        try:
            obj, end = decoder.raw_decode(buf, pos)
        except json.JSONDecodeError:  # the feature runs past the text read so far (or the end of `buf` was reached)
            if len(buf) - pos > MAX_FEATURE:
                raise ValueError("broken GeoJSON: a feature runs past 64 MB") from None
            more = stream.read(chunk)
            if not more:
                if pos < len(buf):
                    raise ValueError("broken GeoJSON: it ends inside a feature") from None
                return
            buf, pos = buf[pos:] + more, 0
            continue
        if isinstance(obj, dict):
            yield obj
        pos = end


def vertices(coords: object) -> list[tuple[float, float]]:
    """GeoJSON positions ([lng, lat, ...]) as (lat, lng), the broken ones dropped."""
    out: list[tuple[float, float]] = []
    for c in coords if isinstance(coords, list) else []:
        if isinstance(c, list) and len(c) >= 2:
            lng, lat = number(c[0]), number(c[1])
            if lat is not None and lng is not None:
                out.append((lat, lng))
    return out


def lines(geometry: object) -> list[list[tuple[float, float]]]:
    """A LineString or MultiLineString as lists of (lat, lng); [] for anything else (points, polygons)."""
    g = geometry if isinstance(geometry, dict) else {}
    coords = g.get("coordinates")
    if g.get("type") == "LineString":
        parts = [vertices(coords)]
    elif g.get("type") == "MultiLineString" and isinstance(coords, list):
        parts = [vertices(c) for c in coords]
    else:
        return []
    return [p for p in parts if len(p) >= 2]


def first_point(geometry: object) -> tuple[float, float] | None:
    """Any geometry's first position as (lat, lng)."""
    coords = geometry.get("coordinates") if isinstance(geometry, dict) else None
    while isinstance(coords, list) and coords and isinstance(coords[0], list):
        coords = coords[0]
    found = vertices([coords])
    return found[0] if found else None


def line_km(line: list[tuple[float, float]]) -> float:
    return sum(km_between(a[0], a[1], b[0], b[1]) for a, b in zip(line, line[1:], strict=False))


def middle(line: list[tuple[float, float]]) -> tuple[float, float]:
    """The vertex where a walk along the line passes half its length: a label point that sits on the line."""
    half, walked = line_km(line) / 2, 0.0
    for a, b in zip(line, line[1:], strict=False):
        walked += km_between(a[0], a[1], b[0], b[1])
        if walked >= half:
            return b
    return line[-1]


def in_box(where: tuple[float, float] | None) -> bool:
    return where is not None and SOUTH <= where[0] <= NORTH and WEST <= where[1] <= EAST


def finnish(props: Mapping[str, Any]) -> bool:
    return any(isinstance(p, dict) and p.get("iso3166_1Alpha2") == COUNTRY for p in listed(props.get("places")))


def listed(value: object) -> list[Any]:
    return value if isinstance(value, list) else []


def props_of(feature: Mapping[str, Any]) -> dict[str, Any]:
    p = feature.get("properties")
    return p if isinstance(p, dict) else {}


def centre_of(feature: Mapping[str, Any]) -> tuple[float, float] | None:
    hint = props_of(feature).get("viewportHint")
    c = hint.get("center") if isinstance(hint, dict) else None
    found = vertices([c]) if isinstance(c, list) else []
    return found[0] if found else first_point(feature.get("geometry"))


def wanted(kind: str, feature: Mapping[str, Any]) -> bool:
    """A feature in Finland inside the box: an area by its centre, a run or lift by its first point."""
    props = props_of(feature)
    if not finnish(props):
        return False
    return in_box(centre_of(feature) if kind == "ski_areas" else first_point(feature.get("geometry")))


def area_of(feature: Mapping[str, Any]) -> dict[str, Any] | None:
    p = props_of(feature)
    where = centre_of(feature)
    if p.get("type") != "skiArea" or p.get("status") in GONE or where is None or not p.get("id"):
        return None
    sources = [s for s in listed(p.get("sources")) if isinstance(s, dict)]
    skimap = sorted({str(s["id"]) for s in sources if s.get("type") == "skimap.org" and s.get("id") is not None})
    sites = [w.strip() for w in listed(p.get("websites")) if isinstance(w, str) and w.strip().startswith(("https://", "http://"))]
    return {"id": str(p["id"]), "name": clean(p.get("name")), "lat": where[0], "lng": where[1], "skimap": skimap, "sites": sites[:3]}


def area_ids(props: Mapping[str, Any]) -> list[str]:
    """The OpenSkiMap areas a run or lift sits in (each a Feature with an id, or a bare id)."""
    out: list[str] = []
    for a in listed(props.get("skiAreas")):
        found = props_of(a).get("id") if isinstance(a, dict) else a
        if isinstance(found, str) and found:
            out.append(found)
    return out


def piece_of(feature: Mapping[str, Any], lift: bool) -> dict[str, Any] | None:
    """A run or lift as what it is ("downhill", "nordic" or "lift"), name, grade or lift type, km, label point, areas."""
    p = props_of(feature)
    if p.get("status") in GONE:
        return None
    uses = listed(p.get("uses"))
    what = "lift" if lift else "downhill" if "downhill" in uses else "nordic" if "nordic" in uses else None
    parts = lines(feature.get("geometry"))
    if what is None or not parts:
        return None
    kind = (clean(p.get("liftType"), 30) or "lift") if lift else GRADES.get(str(p.get("difficulty")), "other")
    where = middle(max(parts, key=line_km))
    return {
        "id": str(p.get("id") or ""),
        "what": what,
        "name": clean(p.get("name")),
        "ref": clean(p.get("ref"), 20),
        "kind": kind,
        "km": sum(line_km(x) for x in parts),
        "lat": where[0],
        "lng": where[1],
        "areas": area_ids(p),
    }


def site_key(url: str) -> str:
    return url.lower().split("://", 1)[-1].removeprefix("www.").rstrip("/")


def groups_of(areas: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """Named areas joined when they share a skimap.org id or a website; areas spanning two resorts are left out."""
    named = [a for a in areas if a["name"] and len(a["skimap"]) < 2]
    parent = list(range(len(named)))

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    first: dict[str, int] = {}
    for i, a in enumerate(named):
        for key in [f"skimap:{s}" for s in a["skimap"]] + [f"site:{site_key(w)}" for w in a["sites"]]:
            if key in first:
                parent[root(i)] = root(first[key])
            else:
                first[key] = i
    joined: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for i, a in enumerate(named):
        joined[root(i)].append(a)
    return list(joined.values())


def mean_point(points: Iterable[tuple[float, float]]) -> tuple[float, float] | None:
    pts = list(points)
    if not pts:
        return None
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


def title(x: Mapping[str, Any]) -> str:
    """A run's or lift's name, else its ref as "Run 8.4" or "Lift 2" (Levi's runs carry refs, not names); else ""."""
    if x["name"]:
        return str(x["name"])
    return f"{'Lift' if x['what'] == 'lift' else 'Run'} {x['ref']}" if x["ref"] else ""


def label(x: Mapping[str, Any]) -> str:
    """What an untitled point is: "T-bar", "Easy run", "Run"."""
    if x["what"] == "lift":
        return str(x["kind"]).replace("_", " ").capitalize()
    return "Run" if x["kind"] == "other" else f"{str(x['kind']).capitalize()} run"


def runs_by_name(downhill: list[dict[str, Any]]) -> dict[str, float]:
    """Km per run, its segments of one title added up. A segment named "A, B" counts for A and for B: OpenStreetMap
    writes a shared segment, and a Finnish and English pair, that way. Transfer routes and off-piste labels are not runs."""
    totals: dict[str, float] = defaultdict(float)
    for x in downhill:
        for part in {p.strip() for p in title(x).split(", ")}:
            if part and not CONNECTOR.search(part):
                totals[part] += x["km"]
    return totals


def longest_run(downhill: list[dict[str, Any]]) -> dict[str, Any] | None:
    totals = runs_by_name(downhill)
    if not totals:
        return None
    name, km = max(totals.items(), key=lambda kv: (kv[1], kv[0]))
    return {"name": name, "km": round(km, 1)}


def points_of(downhill: list[dict[str, Any]], lifts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Up to 12 points for a map, each on its feature's middle: up to 5 lifts while there are runs, the runs, then more
    lifts. Titled ones come first (lifts by length, runs by their km, one point per title), then untitled by length."""
    lift_by: dict[str, dict[str, Any]] = {}
    run_by: dict[str, dict[str, Any]] = {}
    run_km: dict[str, float] = defaultdict(float)
    for x in sorted(lifts, key=lambda x: -x["km"]):
        if title(x):
            lift_by.setdefault(title(x), x)
    for x in sorted(downhill, key=lambda x: -x["km"]):
        if title(x) and not CONNECTOR.search(title(x)):
            run_km[title(x)] += x["km"]
            run_by.setdefault(title(x), x)
    lift_list = list(lift_by.values()) + sorted((x for x in lifts if not title(x)), key=lambda x: -x["km"])
    run_list = sorted(run_by.values(), key=lambda x: (-run_km[title(x)], title(x)))
    run_list += sorted((x for x in downhill if not title(x)), key=lambda x: -x["km"])
    chosen = lift_list[:LIFT_POINTS] + run_list[: POINTS - min(len(lift_list), LIFT_POINTS)] + lift_list[LIFT_POINTS:]
    return [
        {
            "name": title(x) or label(x),
            "lat": round(x["lat"], 4),
            "lng": round(x["lng"], 4),
            "kind": "lift" if x["what"] == "lift" else ("run" if x["kind"] == "other" else x["kind"]),
        }
        for x in chosen[:POINTS]
    ]


def area_view(
    members: list[dict[str, Any]], pieces: list[dict[str, Any]], centre: tuple[float, float], spans: Iterable[str] = ()
) -> dict[str, Any]:
    """One area of the summary from its OpenSkiMap areas, its runs and lifts, and the names of the spanning areas that
    gave it runs or lifts (kept as "aka" when they mention its name, like "Pyhätunturi - Luosto" for Pyhä)."""
    count = Counter(a for x in pieces for a in x["areas"])
    ranked = sorted(members, key=lambda a: (-count[a["id"]], len(a["name"]), a["id"]))
    main = ranked[0]
    name = next((NAMES[m["name"]] for m in ranked if m["name"] in NAMES), main["name"])
    others = {m["name"] for m in members} | {s for s in spans if name_rank(fold(name).split(), s) is not None}
    downhill = [x for x in pieces if x["what"] == "downhill"]
    lifts = [x for x in pieces if x["what"] == "lift"]
    grades = Counter(x["kind"] for x in downhill)
    types = Counter(x["kind"] for x in lifts)
    sites: list[str] = next((m["sites"] for m in ranked if m["sites"]), [])
    return {
        "id": main["id"],
        "name": name,
        "aka": sorted(others - {name}),
        "lat": round(centre[0], 4),
        "lng": round(centre[1], 4),
        "website": sites[0] if sites else None,
        "runs": len(downhill),
        "byDifficulty": {d: grades.get(d, 0) for d in DIFFICULTIES},
        "downhillKm": round(float(sum(x["km"] for x in downhill)), 1),
        "longest": longest_run(downhill),
        "lifts": len(lifts),
        "liftTypes": dict(sorted(types.items(), key=lambda kv: (-kv[1], kv[0]))),
        "nordicKm": round(float(sum(x["km"] for x in pieces if x["what"] == "nordic")), 1),
        "points": points_of(downhill, lifts),
    }


def summarise(
    areas: Iterable[Mapping[str, Any]], runs: Iterable[Mapping[str, Any]], lifts: Iterable[Mapping[str, Any]], built: str
) -> dict[str, Any]:
    """The summary from OpenSkiMap features already picked by `wanted` (the rules are in the module text)."""
    found = [a for a in (area_of(f) for f in areas) if a]
    groups = groups_of(found)
    spanning = {a["id"]: a["name"] for a in found if len(a["skimap"]) > 1 and a["name"]}
    home = {a["id"]: g for g, members in enumerate(groups) for a in members}
    pieces = [x for x in (piece_of(f, lift=False) for f in runs) if x] + [x for x in (piece_of(f, lift=True) for f in lifts) if x]
    member = [{home[a] for a in x["areas"] if a in home} for x in pieces]
    # A group with no downhill run and no lift is not an area: its trails are placed like the unplaced ones.
    alive = {g for x, gs in zip(pieces, member, strict=True) if x["what"] != "nordic" for g in gs}
    owned: dict[int, list[dict[str, Any]]] = defaultdict(list)
    orphans: list[dict[str, Any]] = []
    for x, gs in zip(pieces, member, strict=True):
        for g in gs & alive:
            owned[g].append(x)
        if not gs & alive:
            orphans.append(x)
    centres: dict[int, tuple[float, float]] = {}
    for g in sorted(alive):
        centres[g] = mean_point((x["lat"], x["lng"]) for x in owned[g] if x["what"] != "nordic") or (
            groups[g][0]["lat"],
            groups[g][0]["lng"],
        )
    spans: dict[int, set[str]] = defaultdict(set)
    for x in orphans:
        near = min(((km_between(x["lat"], x["lng"], c[0], c[1]), g) for g, c in centres.items()), default=None)
        if near is not None and near[0] <= (NORDIC_KM if x["what"] == "nordic" else ORPHAN_KM):
            owned[near[1]].append(x)
            spans[near[1]] |= {spanning[a] for a in x["areas"] if a in spanning}
    out = [area_view(groups[g], owned[g], centres[g], spans[g]) for g in sorted(alive)]
    return {
        "source": {**SOURCE, "built": built},
        "box": {"country": COUNTRY, "south": SOUTH, "north": NORTH, "west": WEST, "east": EAST},
        "areas": sorted(out, key=lambda a: (fold(a["name"]), a["id"])),
    }


def dump(doc: Mapping[str, Any]) -> str:
    """Compact JSON with one area per line, so a rebuild reads as a small diff."""
    head = json.dumps({k: v for k, v in doc.items() if k != "areas"}, ensure_ascii=False, separators=(",", ":"))
    rows = ",\n".join(json.dumps(a, ensure_ascii=False, separators=(",", ":")) for a in doc["areas"])
    return head[:-1] + ',"areas":[\n' + rows + "\n]}\n"


def fetch(client: httpx.Client, name: str, folder: Path) -> Path:
    """One world file into `folder`, kept gzipped when the server sends it so; a file already there is reused."""
    for done in (folder / f"{name}.geojson.gz", folder / f"{name}.geojson"):
        if done.exists():
            return done
    part = folder / f"{name}.part"
    with client.stream("GET", f"{BASE_URL}{name}.geojson") as resp:
        resp.raise_for_status()
        zipped = resp.headers.get("content-encoding", "").lower() == "gzip"
        with part.open("wb") as out:
            for block in resp.iter_raw():
                out.write(block)
    return part.rename(folder / f"{name}.geojson{'.gz' if zipped else ''}")


def read(path: Path, kind: str) -> list[dict[str, Any]]:
    opened = gzip.open(path, "rt", encoding="utf-8") if path.suffix == ".gz" else path.open(encoding="utf-8")
    with opened as stream:
        return [f for f in features(stream) if wanted(kind, f)]


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    keep = "--keep" in args
    rest = [a for a in args if a != "--keep"]
    folder = Path(rest[0]) if rest else Path(tempfile.mkdtemp(prefix="openskimap-"))
    folder.mkdir(parents=True, exist_ok=True)
    paths: dict[str, Path] = {}
    try:
        headers = {"user-agent": "findland-mcp-build/0.1", "accept-encoding": "gzip"}
        with httpx.Client(headers=headers, timeout=httpx.Timeout(30.0, read=120.0), follow_redirects=True) as client:
            for name in FILES:
                paths[name] = fetch(client, name, folder)
        picked = {name: read(paths[name], name) for name in FILES}
    finally:
        if not keep:
            for p in [*paths.values(), *folder.glob("*.part")]:
                p.unlink(missing_ok=True)
            if not rest and not any(folder.iterdir()):
                folder.rmdir()
    doc = summarise(picked["ski_areas"], picked["runs"], picked["lifts"], built=datetime.now(UTC).date().isoformat())
    OUT.parent.mkdir(exist_ok=True)
    text = dump(doc)
    OUT.write_text(text, encoding="utf-8")
    sys.stdout.write(f"{len(doc['areas'])} areas, {len(text.encode()) / 1000:.1f} kB -> {OUT}\n")
    for a in doc["areas"]:
        sys.stdout.write(f"  {a['name']}: {a['runs']} runs, {a['downhillKm']} km, {a['lifts']} lifts, nordic {a['nordicKm']} km\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
