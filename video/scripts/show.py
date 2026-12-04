import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json, sys
# usage: show.py file [maxchars]
r = json.load(open(sys.argv[1]))['result']
n = int(sys.argv[2]) if len(sys.argv) > 2 else 3000
sc = r.get('structuredContent')
print(json.dumps(sc if sc else r['content'][0]['text'], indent=1, ensure_ascii=False)[:n])
