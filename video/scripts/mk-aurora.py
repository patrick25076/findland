import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
"""Builds data/aurora-daily.json from today's live answers in data/raw (aurora_outlook, aurora_spot).
Refresh the raw files first with scripts/fetch-aurora.sh."""
import json
from datetime import datetime, timezone, timedelta

raw = 'data/raw/'
o = json.load(open(raw + 'aurora_outlook.json'))['result']['structuredContent']
s = json.load(open(raw + 'aurora_spot.json'))['result']['structuredContent']
night = o['nights'][0]
tonight = s['tonight']
best = s['places'][0]
cloud = best['cloud']['byForecast']
fi = timezone(timedelta(hours=2))  # Finnish winter time


def hhmm(iso):
    return datetime.fromisoformat(iso.replace('Z', '+00:00')).astimezone(fi).strftime('%H:%M')


kp = night['numbers']['kp']
need = night['numbers']['kpNeededOverhead']
bf, bt = night['bestHours']['from'], night['bestHours']['to']
moon = night['numbers']['moonLitPercent']
kp_read = hhmm(tonight['source']['readAt'])
cl_read = hhmm(best['cloud']['sources'][0]['readAt'])
now_read = hhmm(s['asOf'])
day = datetime.fromisoformat(s['asOf'].replace('Z', '+00:00')).astimezone(fi)
dlabel = f"{day.day} {day.strftime('%b')}"
rows = s['map']['lightPollution']['rows']
spots = [{'name': p['name'], 'lat': p['lat'], 'lng': p['lng'], 'best': p['rank'] == 1} for p in s['map']['places']]
km = round(best['distanceKm'])
mins = best['travel']['car']['minutes']
fb = bf.split(':')[0].lstrip('0') or '0'
tb = bt.split(':')[0].lstrip('0') or '0'
fmin, fmax = cloud['fmi'], cloud['metNorway']
mean = best['bestWindow']['cloudPercent']
moon_rise = tonight['moon'].split('rises at ')[-1].rstrip('.')
dark = best['darkness']['score']

spec = {
    'id': 'aurora-daily',
    'still': 1.2,
    'voice': {'voice': 'marin'},
    'scenes': [
        {
            'kind': 'big',
            'say': f"Tonight's aurora forecast: Kp {str(kp).replace('.', ' point ')}. Rovaniemi needs {str(need).replace('.', ' point ')}. But two forecasts disagree about the clouds.",
            'show': f"Tonight's aurora forecast: Kp {kp}. Rovaniemi needs {need}. But two forecasts disagree about the clouds.",
            'photo': 'photos/aurora.webp',
            'source': f"Kp: NOAA SWPC forecast, read {dlabel}, {kp_read} Finnish time",
            'credit': 'Photo: northern lights over Inari, 2018, by Ximonic (Simo Räsänen), CC BY-SA 4.0, Wikimedia Commons. Not tonight\'s sky.',
            'data': {'kicker': f"Rovaniemi, tonight, {day.strftime('%a')} {dlabel}",
                     'items': [{'label': 'Aurora strength (Kp)', 'value': kp, 'decimals': 1, 'color': '#bdefd9'},
                               {'label': 'Rovaniemi needs', 'value': need, 'decimals': 1, 'small': True, 'color': '#adb2ae'}]},
        },
        {
            'kind': 'clock',
            'say': f"Best hours: {fb} to {tb} in the morning. The moon is a thin crescent.",
            'show': f"Best hours: {fb} to {tb} in the morning. The moon is a thin crescent.",
            'source': f"Best hours: NOAA SWPC Kp and FMI cloud forecast, read {dlabel}, {kp_read} to {now_read}. Moon: computed by FindLand",
            'data': {'from': 17, 'to': 32, 'winFrom': 25, 'winTo': 28, 'title': 'Best hours tonight', 'winLabel': f"{bf} to {bt}",
                     'note': f"Dark from 17:00 to 08:00. Moon {moon} % lit, rises {moon_rise}."},
        },
        {
            'kind': 'bars',
            'say': f"The Finnish Met Institute says {fmin} percent cloud. MET Norway says {fmax}.",
            'show': f"The Finnish Met Institute says {fmin} percent cloud. MET Norway says {fmax}.",
            'source': f"Cloud at the best spot, 03:00 to 05:00. FMI open data and MET Norway, both CC BY 4.0, read {dlabel}, {cl_read}",
            'data': {'title': 'Cloud tonight, 03:00 to 05:00', 'items': [{'label': 'Finnish Met Institute', 'value': fmin, 'color': '#bdefd9'}, {'label': 'MET Norway', 'value': fmax, 'color': '#f2c46b'}], 'foot': f"Average of the two: {mean} %"},
        },
        {
            'kind': 'map',
            'say': f"If you go, go north: Norvajärvi lake shore, {mins} minutes by car. Very dark.",
            'show': f"If you go, go north: Norvajärvi lake shore, {mins} minutes by car. Very dark.",
            'source': f"Darkness: NASA night lights (public domain, credit NASA GIBS). Places: Lipas (CC BY 4.0), OpenStreetMap. Drive time is an estimate, read {dlabel}",
            'data': {'centre': {'lat': 66.5, 'lng': 25.73, 'label': 'City centre'}, 'rows': rows, 'spots': spots,
                     'title': 'Yellow is city light. Dark is good.', 'bestLine': best['name'], 'bestSub': f"{km} km north · {mins} min by car · dark {dark}/100"},
        },
        {
            'kind': 'say',
            'say': "Decide at the last minute. Step outside, look up. Stay off the ice.",
            'source': 'Aurora comes in bursts of 10 to 20 minutes. This is a forecast, not a promise. No source says the lake ice is safe.',
            'data': {'kicker': 'The plan', 'lines': ['Step outside.', 'Look up.', 'Go if it clears.'], 'color': '#3dffa2', 'small': 'Stay on the shore. Never walk on the ice.'},
        },
        {
            'kind': 'end',
            'say': "Ask it in ChatGPT or Claude, at findland dot app.",
            'show': "Ask it in ChatGPT or Claude. findland.app",
            'data': {'ask': 'Should I go out for the northern lights tonight?', 'note': f"Data read {dlabel} 2026. Voice: AI generated."},
        },
    ],
}
json.dump(spec, open('data/aurora-daily.json', 'w'), indent=1, ensure_ascii=False)
print('ok', kp, need, bf, bt, fmin, fmax, mean, km, mins, dark, kp_read, cl_read, now_read)
