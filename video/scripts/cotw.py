import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json
r = json.load(open('data/raw/price_outlook20.json'))['result']['structuredContent']
for o in r['outlooks']:
    if 'Call of the Wild' in o['product']:
        print(o['product'], o['source'], o['readings'], o['basis'])
        for h in o['history']:
            print(h['date'], h['price'], h['source'])
        print(o['facts'])
        print(o['now']['readAt'])
