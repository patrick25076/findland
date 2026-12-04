import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json
r = json.load(open('data/raw/price_outlook20.json'))['result']['structuredContent']
print({k: v for k, v in r.items() if k != 'outlooks'})
for o in r['outlooks']:
    now = o['now']['price'] if o.get('now') else None
    ya = (o.get('yearAgo') or {}).get('price')
    chg = [(c['from'], c['to'], c['percent'], c['firstSeenNew']) for c in o.get('changes', [])]
    print(o['business'], '|', o['product'][:50], '|', o['readings'], o['firstReading'], '| now', now, '| yearAgo', ya, '| chg', chg, o.get('verdict'))
