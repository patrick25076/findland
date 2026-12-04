# Prints which ids engine1's file carries for Bokun and FareHarbor operators.
import collections
import json
import re

d = json.load(open("data/towns/rovaniemi.engines.json"))["doors"]
print(collections.Counter(k for v in d.values() for k in v))
skip = ("pagesRead", "evidence", "name", "kind", "website", "readAt", "engine", "engineName", "sourceUrl")
have = 0
for k, v in d.items():
    if v.get("engine") in ("bokun", "fareharbor"):
        ids = {x: v[x] for x in v if x not in skip}
        if re.search(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", json.dumps(v)):
            have += 1
        print(k, v["engine"], json.dumps(ids)[:230])
print("with a channel id somewhere:", have)
