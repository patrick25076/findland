# Task tm2: print where a door's phone and offers sit in both kept copies, for checking by hand.
# Run: python3 scripts/time-machine/show.py <doorId> ...
import json
import re
import sys

steady = json.load(open("data/time-machine/rovaniemi-steady.json"))
copies = json.load(open("data/time-machine/private/rovaniemi-copies.json"))  # local only, not in git


def around(text, start, end):
    return re.sub(r"\s+", " ", text[max(0, start - 40) : end + 40])


for door_id in sys.argv[1:]:
    s, c = steady[door_id], copies[door_id]
    print(f"\n=== {door_id} {s['url']}\n{s['line']}")
    for which in ("oldest", "newest"):
        text = c[which]["text"]
        print(f"--- {which} copy, kept {c[which]['acquiredAt']}, {len(text)} characters")
        if s.get("phone"):
            digits = re.sub(r"\D", "", s["phone"])
            digits = re.sub(r"^(00358|358|0)", "", digits)
            pattern = r"\D{0,3}".join(digits)
            m = re.search(pattern, text)
            print(f"  phone {s['phone']}: " + (f"...{around(text, m.start(), m.end())}..." if m else "NOT FOUND"))
        for offer in s["offers"]:
            m = re.search(r"\s+".join(map(re.escape, offer.split())), text, re.I)
            print(f"  offer {offer}: " + (f"...{around(text, m.start(), m.end())}..." if m else "NOT FOUND"))
