# Builds data/availability/rovaniemi.aliases.json: one business often has two doors in the town file (one from
# its website, one from the map). A door with no live reader of its own points to the door of the same business
# that has one: same website host, or the very same name. No network, only the files in the repo.
# python3 scripts/availability/build-aliases.py
import json
import re
from urllib.parse import urlparse

doors = json.load(open("data/towns/rovaniemi.merged.json"))["doors"]
doors = list(doors.values()) if isinstance(doors, dict) else doors
live = {}
for system in ("johku", "fareharbor", "bokun"):
    for door, op in json.load(open(f"data/availability/rovaniemi.{system}.json"))["operators"].items():
        live[door] = op


def host(url):
    try:
        return urlparse(url if "//" in url else "https://" + url).hostname.replace("www.", "")
    except Exception:
        return ""


def plain(name):
    return re.sub(r"[^a-z0-9]+", " ", (name or "").lower()).strip()


by_host = {}
by_name = {}
for door, op in live.items():
    by_host.setdefault(op["site"].replace("www.", ""), door)
    by_name.setdefault(plain(op["name"]), door)

by_stem = {h.split(".")[0].replace("-", ""): door for h, door in by_host.items()}
aliases = {}
for d in doors:
    if d["id"] in live:
        continue
    h = host(d.get("website") or "")
    # Same website counts only for the website's own door: a restaurant or a villa on a resort's website is
    # another business and must not answer with the resort's tours.
    target = by_host.get(h) if h and d["id"] == "door-" + h.replace(".", "-") else None
    why = "same website"
    if not target and len(plain(d.get("name"))) >= 6:
        target = by_name.get(plain(d.get("name")))
        why = "same name"
    if not target and len(plain(d.get("name")).replace(" ", "")) >= 8:
        # "Santa Claus Reindeer" and santaclausreindeer.fi: the name is the website's name.
        target = by_stem.get(plain(d.get("name")).replace(" ", ""))
        why = "the name is the website's name"
    if target:
        aliases[d["id"]] = {"to": target, "why": why, "name": d.get("name")}

json.dump({"builtAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(), "aliases": aliases}, open("data/availability/rovaniemi.aliases.json", "w"), indent=1, ensure_ascii=False)
print(len(aliases), "doors now point to a business with a live reader")
for k, v in list(aliases.items())[:60]:
    print(" ", v["name"], "|", k, "->", v["to"], "|", v["why"])
