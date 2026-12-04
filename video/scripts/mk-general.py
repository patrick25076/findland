import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
"""Writes the four general videos: price, rooms, book, tips. Today's numbers are the dated example (read 4 Dec 2026)."""
import json

D = 'data/'
CONNECT = {'kind': 'connect', 'say': 'Connect FindLand once. Open ChatGPT or Claude, add findland dot app, and ask.',
           'show': 'Connect FindLand once. Open ChatGPT or Claude, add findland.app, and ask.', 'data': {}}
SERIES = {'kind': 'series', 'say': 'Then ask it any night, any trip.', 'data': {}}
VOICE = {'voice': 'marin'}


def save(name, scenes, still=1.0):
    json.dump({'id': name, 'still': still, 'voice': VOICE, 'scenes': scenes}, open(D + name + '.json', 'w'), indent=1, ensure_ascii=False)


# ---- 2 prices ----
save('price', [
    {'kind': 'question', 'say': 'Book my Lapland tours now, or wait?', 'photo': 'photos/husky.webp',
     'credit': 'Photo: dog sled at Saariselkä by KotaiB, CC BY-SA 4.0, Wikimedia Commons',
     'data': {'text': 'Book my Lapland tours now, or wait?', 'accent': '#f2c46b'}},
    {'kind': 'chat', 'say': "Ask your AI chat. It reads two years of the operators' own price pages.",
     'source': "Example read 4 Dec 2026. Operator's own page, bearhillhusky.com; earlier copies from Keenable Time Machine",
     'data': {'question': 'Should I book the husky safari now or wait?',
              'card': {'label': 'Husky safari, per adult', 'big': '249 €', 'bigLabel': 'today (210 € in Jan 2025)', 'color': '#f2c46b',
                       'rows': [['Jan 2025', '210 €'], ['May 2025', '229 €'], ['Since Jun 2026', '249 €']], 'dated': 'Example: 4 Dec 2026, 8 readings'}}},
    {'kind': 'line', 'say': 'For example, one husky safari: 210 euro in January 2025, 249 now.',
     'show': 'For example, one husky safari: 210 euro in January 2025, 249 now.',
     'source': "Example: Bearhill Husky, Call of the Wild. Operator's own page, 8 readings, 14 Jan 2025 to 4 Dec 2026",
     'data': {'title': 'Example: price per adult', 'unit': ' €', 'min': 200, 'max': 260, 'foot': '+19 % in two winters',
              'points': [{'date': '2025-01-14', 'price': 210, 'label': '210'}, {'date': '2025-05-14', 'price': 229, 'label': '229'},
                         {'date': '2025-07-17', 'price': 229}, {'date': '2026-02-26', 'price': 229}, {'date': '2026-06-01', 'price': 249, 'label': '249'},
                         {'date': '2026-10-23', 'price': 249}, {'date': '2026-11-23', 'price': 249}, {'date': '2026-12-04', 'price': 249}]}},
    {'kind': 'big', 'say': 'Across 46 tours, 11 went up at some point. Only 3 went down.',
     'source': "FindLand price history, operators' own pages, Nov 2024 to 4 Dec 2026, counted 4 Dec 2026. Past prices, not a forecast",
     'data': {'kicker': '46 tours, 203 prices', 'items': [{'label': 'Went up', 'value': 11, 'color': '#f2c46b', 'small': True}, {'label': 'Went down', 'value': 3, 'color': '#7ff0c3', 'small': True}]}},
    CONNECT, SERIES])

# ---- 3 availability ----
save('rooms', [
    {'kind': 'question', 'say': 'Is it already sold out?', 'data': {'text': 'Is it already sold out?', 'accent': '#f2c46b'}},
    {'kind': 'chat', 'say': "Ask your AI chat. It reads the operators' own booking calendars, live.",
     'source': "Example read 4 Dec 2026, 15:05 Finnish time, from Bearhill Husky's own booking system. Seats are not held",
     'data': {'question': 'Husky safari for 2 tomorrow, is there room?',
              'card': {'label': 'Husky safari, Sat 5 Dec, 2 people', 'big': '0 seats', 'bigLabel': 'of 6 departures', 'color': '#f2c46b',
                       'rows': [['Call of the Wild', '09:00, 11:30 sold out'], ['Happy Trail', '12:00 sold out, 13:30 1 left'], ['Next free', 'Tue 8 Dec']],
                       'dated': 'Example: 4 Dec 2026, 15:05'}}},
    {'kind': 'matrix', 'say': 'For example, one big husky operator, tomorrow: six departures, no seats for two.',
     'source': 'Example read 4 Dec 2026, 15:05 Finnish time, from the operator\'s own booking calendar. Seats are not held and can sell',
     'data': {'title': 'Example: Sat 5 Dec, 2 people', 'rows': [
         {'name': 'Call of the Wild', 'cells': [{'label': '09:00', 'status': 'full'}, {'label': '11:30', 'status': 'full'}]},
         {'name': 'Happy Trail', 'cells': [{'label': '12:00', 'status': 'full'}, {'label': '13:30', 'status': 'left'}]},
         {'name': 'Running with the Pack', 'cells': [{'label': '10:30', 'status': 'full'}, {'label': '12:00', 'status': 'full'}]}]}},
    {'kind': 'nextfree', 'say': 'And it tells you the next free day.',
     'source': 'Example read 4 Dec 2026, 15:05. Bearhill Husky booking calendar. Born to Run has no room for 2 in December',
     'data': {'title': 'Example: next free for 2', 'rows': [{'name': 'Happy Trail', 'date': 'Tue 8 Dec', 'days': 4}, {'name': 'Call of the Wild', 'date': 'Wed 9 Dec', 'days': 5}, {'name': 'Running with the Pack', 'date': 'Fri 18 Dec', 'days': 14}]}},
    CONNECT, SERIES])

# ---- 4 booking ----
CH = 'Book me a husky safari on 13 February, 2 people, 14:00'
DEMO = 'Demo farm run by us. Not a real company'
save('book', [
    {'kind': 'question', 'say': 'What if your AI chat could book it for you?', 'data': {'text': 'What if your AI chat could book it for you?'}},
    {'kind': 'shots', 'say': 'It opens the booking page, picks the date and fills in the form. Eighteen seconds.', 'show': 'It opens the booking page, picks the date and fills in the form. 18 seconds.',
     'source': 'A real run on our own demo farm, 4 Dec 2026. Name and phone are covered',
     'data': {'chat': CH, 'demoTag': DEMO, 'shots': [
         {'img': 'run/step-2.jpg', 'text': 'Chose the tour', 't': 10, 'fx': 0.7},
         {'img': 'run/step-4.jpg', 'text': 'Picked 14:00', 't': 11, 'fx': 0.85},
         {'img': 'run/step-8.jpg', 'text': 'Typed the form. The message says an AI sent it', 't': 17, 'fx': 0.85}]}},
    {'kind': 'shots', 'say': 'Then it stops. Nothing is sent until you say yes.',
     'source': 'A real run on our own demo farm, 4 Dec 2026',
     'data': {'demoTag': DEMO, 'shots': [{'img': 'run/step-9.jpg', 'text': 'Stopped on the last page. Nothing is sent until you say yes', 't': 18, 'fx': 0.85, 'stop': True}]}},
    {'kind': 'shots', 'say': 'You say yes. It sends, and reads the confirmation.',
     'source': 'A real run on our own demo farm, 4 Dec 2026. The farm answers every request itself',
     'data': {'demoTag': DEMO, 'shots': [{'img': 'run/step-11.jpg', 'text': 'Request received', 't': 22, 'fx': 0.55, 'yes': True}]}},
    CONNECT, SERIES], still=1.0)

# ---- 5 tips ----
save('tips', [
    {'kind': 'question', 'say': 'What do travellers wish they knew?', 'data': {'text': 'What do travellers wish they knew?'}},
    {'kind': 'chat', 'say': 'Ask anything. Answers come from thousands of sourced tips. For example: bus 8 runs to Santa Claus Village all year.',
     'show': 'Ask anything. Answers come from thousands of sourced tips. For example: bus 8 runs to Santa Claus Village all year.',
     'source': 'Example read 4 Dec 2026. 13,844 tips from public pages, rewritten in our words. Newest page 30 Nov 2026',
     'data': {'question': 'How do I get to Santa Claus Village without a car?',
              'card': {'label': 'Travellers say', 'big': '8 pages', 'bigLabel': 'say bus 8 runs all year', 'color': '#bdefd9',
                       'rows': [['Bus 8', 'City centre to the village'], ['Time', '15 to 25 minutes'], ['Newest page', '30 Nov 2026']], 'dated': 'Example: 4 Dec 2026'}}},
    {'kind': 'tip', 'say': 'Meeting Santa is free. The photo costs 35 euro.', 'show': 'Meeting Santa is free. The photo costs 35 euro.',
     'source': 'Example: 6 pages say this, newest 13 Nov 2026. Travellers and guide writers say, not checked facts',
     'data': {'n': 2, 'text': 'Entry, parking and meeting Santa are free. The official photo is 35 €.', 'pages': 6, 'newest': '13 Nov 2026'}},
    {'kind': 'tip', 'say': 'A taxi from the airport is about 35 to 40 euro. Ask the price first.', 'show': 'A taxi from the airport is about 35 to 40 euro. Ask the price first.',
     'source': "Example: 5 pages say this, newest 25 Oct 2026. One article's estimate, not a fixed fare",
     'data': {'n': 3, 'text': 'Airport taxi to the centre: about 35 to 40 €. Ask the price first.', 'pages': 5, 'newest': '25 Oct 2026'}},
    CONNECT, SERIES])
print('ok')
