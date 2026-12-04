import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json
p = 'data/price.json'
d = json.load(open(p))
S = d['scenes']


def t(i, say, show=None):
    S[i]['say'] = say
    S[i]['show'] = show or say


t(0, "This husky safari cost two hundred and ten euro two winters ago. Now it is two hundred and forty nine.", "This husky safari cost 210 euro two winters ago. Now it is 249.")
t(1, "January 2025: two ten. May: two twenty nine. June 2026: two forty nine. That is nineteen percent more.", "January 2025: 210. May: 229. June 2026: 249. That is 19 percent more.")
t(2, "We checked forty six Rovaniemi tours. Eleven went up at some point. Only three went down.", "We checked 46 Rovaniemi tours. 11 went up at some point. Only 3 went down.")
t(3, "At Christmas, one northern lights tour goes from two fifty to three hundred euro.", "At Christmas, one northern lights tour goes from 250 to 300 euro.")
t(4, "Only six tours go back two winters. This is the past, not a forecast.", "Only 6 tours go back two winters. This is the past, not a forecast.")
t(5, "Ask it in ChatGPT or Claude, at findland dot app.", "Ask it in ChatGPT or Claude. findland.app")
json.dump(d, open(p, 'w'), indent=1, ensure_ascii=False)
