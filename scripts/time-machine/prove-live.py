# Task tm2 proof: the steady field in get_door and the two copy pages, on a running app.
# Run: python3 scripts/time-machine/prove-live.py [https://findland.app]
# Only reads: find_businesses (puts the town's doors in the store, as any search does) and get_door.
import json
import re
import sys
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://findland.app"
HEADERS = {"content-type": "application/json", "accept": "application/json, text/event-stream"}


def tool(name, args):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}})
    req = urllib.request.Request(f"{BASE}/api/mcp", body.encode(), HEADERS)
    with urllib.request.urlopen(req, timeout=60) as res:
        text = res.read().decode()
    data = next((line[5:] for line in text.splitlines() if line.startswith("data:")), text)
    return json.loads(data)["result"].get("structuredContent", {})


for query in ("taxi", "northern lights tour", "lämpöpumppu LVI"):
    found = tool("find_businesses", {"query": query, "town": "Rovaniemi"}).get("businesses", [])
    print(f'find_businesses "{query}":')
    for b in found:
        print(f"  {b['doorId']} canBook={b['canBook']} steady={(b.get('steady') or {}).get('line')}")

for door_id in ("door-taksirovaniemi-fi", "door-rovanieminorthernlightstours-com", "door-lvi-lamsa-fi", "door-demo-business"):
    door = tool("get_door", {"doorId": door_id})
    steady = door.get("steady")
    print(f"\nget_door {door_id}: steady = {steady['line'] if steady else None}")
    if not steady:
        print(f"  {door.get('error', 'no line, as it should be when the copies do not support one')}")
        continue
    for source in steady["sources"]:
        url = source["url"].replace("https://findland.app", BASE)
        with urllib.request.urlopen(url, timeout=30) as res:
            html = res.read().decode()
        marks = re.findall(r"<mark[^>]*>([^<]*)</mark>", html)
        print(f"  {source['label']}: {url} HTTP {res.status}, marked: {marks}")
