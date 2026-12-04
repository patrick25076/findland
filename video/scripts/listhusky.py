import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json
r = json.load(open('data/raw/find_husky.json'))['result']['structuredContent']
print([k for k in r.keys()])
for b in r.get('results', r.get('businesses', []))[:25]:
    print(b.get('doorId') or b.get('id'), '|', b.get('name'), '|', str(b.get('howTheyBook', ''))[:80], '|', b.get('liveAvailability') or b.get('availability') or '')
