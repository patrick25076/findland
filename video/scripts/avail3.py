import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json
for i in (1, 2, 3, 4):
    r = json.load(open(f'data/raw/avail_bear{i}.json'))['result']['structuredContent']
    print(r['offer']['name'], '| avail', r['available'], '| price', r.get('pricePerPerson'), r.get('total'), '| read', r['readAt'])
    for t in r.get('times', []):
        print('   ', t)
    print('  note:', r.get('note'))
    print('  other:', json.dumps(r.get('otherFreeDates'))[:400])
