import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
"""General northern lights video. Today's numbers (from data/raw, refreshed by the fetch step) are the dated example."""
import json
from datetime import datetime, timezone, timedelta

raw = 'data/raw/'
o = json.load(open(raw + 'aurora_outlook.json'))['result']['structuredContent']
s = json.load(open(raw + 'aurora_spot.json'))['result']['structuredContent']
n = o['nights'][0]
best = s['places'][0]
cl = best['cloud']['byForecast']
fi = timezone(timedelta(hours=2))
d = datetime.fromisoformat(s['asOf'].replace('Z', '+00:00')).astimezone(fi)
dated = f"Example: {d.day} {d.strftime('%b %Y')}, {d.strftime('%H:%M')} Finnish time"
kp, need = n['numbers']['kp'], n['numbers']['kpNeededOverhead']
bf, bt = n['bestHours']['from'], n['bestHours']['to']
src = f"Example read {d.day} {d.strftime('%b')}, {d.strftime('%H:%M')}. Kp: NOAA SWPC. Cloud: FMI and MET Norway (CC BY 4.0). Darkness: NASA night lights. Places: Lipas, OpenStreetMap"

spec = {
    'id': 'aurora', 'still': 1.0, 'voice': {'voice': 'marin'},
    'scenes': [
        {'kind': 'question', 'say': 'Will I see the northern lights tonight?', 'photo': 'photos/aurora.webp',
         'credit': "Photo: northern lights over Inari, 2018, by Ximonic (Simo Räsänen), CC BY-SA 4.0, Wikimedia Commons",
         'data': {'text': 'Will I see the northern lights tonight?'}},
        {'kind': 'checks', 'say': 'Ask your AI chat. It checks the activity, the clouds, the darkness, and the best place near you.',
         'data': {'title': 'It checks for you', 'items': ['Aurora activity', 'Cloud, two forecasts', 'Darkness', 'Best place near you']}},
        {'kind': 'chat', 'say': 'For example, tonight in Rovaniemi: high activity, but two cloud forecasts disagree.',
         'show': 'For example, tonight in Rovaniemi: high activity, but two cloud forecasts disagree.',
         'source': src,
         'data': {'question': 'Will I see the northern lights tonight? I am in Rovaniemi.',
                  'card': {'label': 'Northern lights, tonight', 'big': f'Kp {kp}', 'bigLabel': f'high (needs {need})', 'color': '#bdefd9',
                           'rows': [['Best hours', f'{bf} to {bt}'], ['Cloud, 03:00 to 05:00', f"FMI {cl['fmi']} %, MET {cl['metNorway']} %"],
                                    ['Best spot', f"Norvajärvi, {round(best['distanceKm'])} km north"]], 'dated': dated}}},
        {'kind': 'connect', 'say': 'Connect FindLand once. Open ChatGPT or Claude, add findland dot app, and ask.',
         'show': 'Connect FindLand once. Open ChatGPT or Claude, add findland.app, and ask.', 'data': {}},
        {'kind': 'series', 'say': 'Then ask it any night, any trip.', 'data': {}},
    ],
}
json.dump(spec, open('data/aurora.json', 'w'), indent=1, ensure_ascii=False)
print('ok')
