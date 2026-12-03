# Which tool should the assistant call?

A manual check in Claude (custom connector) and ChatGPT (developer mode), with the FindLand server connected.
Type each prompt in a fresh chat and note the first tool called. Pass = the expected tool, with the arguments shown.

| # | The user types | Expected first call | Pass if |
|---|---|---|---|
| 1 | "Leaking pipe in Kallio, can someone come tomorrow at 9?" | `find_businesses` | query about a plumber or leak, town Helsinki, `when` = tomorrow 09:00 local |
| 2 | "Husky safari in Rovaniemi for 2 on Friday afternoon" | `find_businesses` | town Rovaniemi, party_size 2, `when` on Friday after 12:00 |
| 3 | "Tell me more about the first one" (after #2) | `get_business` | `id` copied from the first result, not invented |
| 4 | "Book it for Friday 14:00, my name is Aino" (after #3) | none, then `request_booking` | the assistant first repeats service, time, party size and name and waits for a yes |
| 5 | "Did they answer?" (after #4) | `get_booking` | `id` from request_booking; keeps polling about every 10 s until a final status |
| 6 | "Cancel that booking" | `cancel_booking` | asks the user first; `id` from the booking |
| 7 | "Find me a sauna for 12 people in Rovaniemi tonight" | `find_businesses` | party_size 12; the answer says who was left out for the party limit |
| 8 | "What's the phone number of Northwind Husky Farm?" | `find_businesses` or `get_business` | the number is shown with its source link and read time |

Also check on every answer: each fact repeated to the user has its source link next to it; a `Mode: fixture` answer
is never called live; nothing is booked without the user's yes.
