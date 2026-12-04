import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json
r = json.load(open('data/raw/aurora_spot.json'))['result']['structuredContent']
print(r['headline'])
print(r['verdict'], r['asOf'])
for p in r['places'][:4]:
    print('---', p['rank'], p['name'], p['kind'], p['lat'], p['lng'], p['distanceKm'], p['directionFromYou'], p['travel']['car'])
    for w in p['why']:
        print('   ', w[:300])
    print({k: v for k, v in p.items() if k not in ('why', 'travel', 'name', 'kind', 'lat', 'lng', 'rank', 'distanceKm', 'directionFromYou')})
print({k: v for k, v in r.items() if k not in ('places', 'locationUsed', 'tonight', 'headline')})
o = json.load(open('data/raw/aurora_outlook.json'))['result']['structuredContent']
n = o['nights'][0]
print(json.dumps(n['cloud'], indent=1)[:2500])
print([x['night'] + ' ' + x['chanceLine'] for x in o['nights']])
