import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json, glob
seen = {}
for f in sorted(glob.glob('data/raw/tips_q*.json')):
    try:
        r = json.load(open(f))['result']['structuredContent']
    except Exception as e:
        print(f, 'ERR', e); continue
    for t in r.get('tips', []):
        seen[t['tip']] = t
for t in sorted(seen.values(), key=lambda t: -t['sourceCount']):
    print(t['sourceCount'], t['newestDate'], t['topic'], '|', t['tip'][:230])
