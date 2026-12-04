# The share of the 150 most important operators that get a live availability answer.
# "Most important" here: the 150 businesses with a door that travellers write about most, by the number of
# sources in intel1's file (data/towns/rovaniemi.intel.json). Before = the end of the first job. After = now.
# python3 scripts/availability/share.py
import collections
import json
import subprocess

intel = json.load(open("data/towns/rovaniemi.intel.json"))["businesses"]
engines = json.load(open("data/towns/rovaniemi.engines.json"))["doors"]
live = {}
for system in ("bokun", "fareharbor", "johku"):
    for door in json.load(open(f"data/availability/rovaniemi.{system}.json"))["operators"]:
        live.setdefault(door, system)
# A second listing of the same business answers through the first one.
for door, to in json.load(open("data/availability/rovaniemi.aliases.json"))["aliases"].items():
    if to["to"] in live:
        live.setdefault(door, live[to["to"]])
# Before: the doors in the Bokun and FareHarbor files at the end of the first job (commit 89ea690).
was = set()
for system in ("bokun", "fareharbor"):
    text = subprocess.run(["git", "show", f"89ea690:data/availability/rovaniemi.{system}.json"], capture_output=True, text=True, check=True).stdout
    was |= set(json.loads(text)["operators"])

with_door = [b for b in intel if b.get("doorId")]
top = sorted(with_door, key=lambda b: (-b.get("sourceCount", 0), -b.get("pageCount", 0)))[:150]
print("businesses in the intel file:", len(intel), "| with a door:", len(with_door), "| top taken:", len(top))
print("least written about of the 150:", top[-1]["name"], top[-1].get("sourceCount"), "sources")

before = [b for b in top if b["doorId"] in was]
after = [b for b in top if b["doorId"] in live]
print(f"before: {len(before)} of {len(top)} = {100 * len(before) / len(top):.0f} %")
print(f"after:  {len(after)} of {len(top)} = {100 * len(after) / len(top):.0f} %")
print("by system after:", dict(collections.Counter(live[b["doorId"]] for b in after)))

rest = [b for b in top if b["doorId"] not in live]
kinds = collections.Counter((engines.get(b["doorId"]) or {}).get("engine", "not in the engines file") for b in rest)
print("the rest, by how they take bookings:", kinds.most_common())
print("\nthe 15 most written about without a live answer:")
for b in rest[:15]:
    e = engines.get(b["doorId"]) or {}
    print(f"  {b['name']} ({b.get('sourceCount')} sources): {e.get('engine', 'not in the engines file')}, {e.get('kind', '')}")
print("\nnew since then:", [f"{b['name']} ({live[b['doorId']]})" for b in after if b["doorId"] not in was])
