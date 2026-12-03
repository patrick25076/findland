# Task tm2, part 1: compare the oldest and newest kept copy of each home page.
# Run: python3 scripts/time-machine/compare.py <measure.json from measure.ts>
import collections
import json
import re
import sys

rows = json.load(open(sys.argv[1]))
doors = {d["id"]: d for d in json.load(open("data/towns/rovaniemi.json"))["doors"]}

PRICE = re.compile(r"(?:€\s?\d[\d   .,]*\d|€\s?\d|\d[\d   .,]*\s?(?:€|eur\b|euro))", re.I)
PHONE = re.compile(r"(?:\+358|\b0)[\d\s\-()]{6,14}\d")
HOURS = re.compile(r"\b\d{1,2}[.:]\d{2}\s?[-–]\s?\d{1,2}[.:]\d{2}\b|\b\d{1,2}\s?[-–]\s?\d{1,2}\b(?=\s|$)")


def months(a, b):
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def norm_phone(p):
    d = re.sub(r"\D", "", p)
    return "0" + d[3:] if d.startswith("358") else d


def prices(t):
    return {re.sub(r"[\s  ]", "", m).lower().replace("euro", "€").replace("eur", "€") for m in PRICE.findall(t)}


def phones(t):
    return {x for x in (norm_phone(m) for m in PHONE.findall(t)) if 9 <= len(x) <= 11}


def hours(t):
    return {re.sub(r"\s", "", m).replace(".", ":").replace("–", "-") for m in HOURS.findall(t) if re.search(r"[.:]", m)}


cnt = collections.Counter()
spans, oldest_month, out = [], collections.Counter(), []
for r in rows:
    v = r["versions"]
    if len(v) >= 2:
        spans.append(months(v[-1], v[0]))
        oldest_month[v[-1][:7]] += 1
    if not r.get("oldest") or not r.get("newest"):
        continue
    o, n = r["oldest"]["text"], r["newest"]["text"]
    d = doors[r["id"]]
    cnt["read"] += 1
    same = re.sub(r"\s+", " ", o) == re.sub(r"\s+", " ", n)
    cnt["identical"] += same
    cnt["old_under_200_chars"] += len(o) < 200
    cnt["new_under_200_chars"] += len(n) < 200
    po, pn = prices(o), prices(n)
    cnt["price_in_old"] += bool(po)
    cnt["price_in_new"] += bool(pn)
    cnt["price_in_both"] += bool(po and pn)
    cnt["price_set_differs"] += bool(po and pn and po != pn)
    ho, hn = phones(o), phones(n)
    dp = norm_phone(d.get("phone") or "")
    cnt["door_has_phone"] += bool(dp)
    cnt["phone_in_old"] += bool(ho)
    cnt["phone_in_new"] += bool(hn)
    cnt["phone_in_both"] += bool(ho and hn)
    cnt["same_phone_in_both"] += bool(ho & hn)
    cnt["phone_in_both_none_shared"] += bool(ho and hn and not ho & hn)
    cnt["door_phone_in_old"] += bool(dp and dp in ho)
    cnt["door_phone_in_new"] += bool(dp and dp in hn)
    cnt["door_phone_in_both"] += bool(dp and dp in ho and dp in hn)
    uo, un = hours(o), hours(n)
    cnt["hours_in_old"] += bool(uo)
    cnt["hours_in_new"] += bool(un)
    cnt["hours_in_both"] += bool(uo and un)
    cnt["hours_differ"] += bool(uo and un and uo != un)
    offs = [x["name"] for x in d["offers"]]
    lo, ln = o.lower(), n.lower()
    in_old = {x for x in offs if x.lower() in lo}
    in_new = {x for x in offs if x.lower() in ln}
    cnt["door_has_offers"] += bool(offs)
    cnt["an_offer_named_in_new"] += bool(in_new)
    cnt["an_offer_in_new_not_old"] += bool(in_new - in_old)
    cnt["an_offer_in_both"] += bool(in_new & in_old)
    out.append(
        dict(id=r["id"], n=len(v), old=v[-1][:10], new=v[0][:10], lo=len(o), ln=len(n), same=same,
             po=sorted(po)[:8], pn=sorted(pn)[:8], ho=sorted(ho), hn=sorted(hn), dp=dp, uo=sorted(uo)[:4], un=sorted(un)[:4],
             newoff=sorted(in_new - in_old)[:4], bothoff=len(in_new & in_old), noff=len(offs))
    )

copies = sorted(len(r["versions"]) for r in rows)
print("doors", len(rows), "copies per door", copies)
spans.sort()
print("span in months, doors with 2+ copies:", spans, "median", spans[len(spans) // 2])
print("oldest copy month:", sorted(oldest_month.items()))
for k, v in cnt.items():
    print(f"{k}: {v}")
if "-v" in sys.argv:
    for x in out:
        print(json.dumps(x, ensure_ascii=False))
