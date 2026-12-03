owner: Patrick's agents
status: done
folders: src/tonight, src/app/api/tonight, src/app/live, src/app/chat, README.md
on the demo path: addition to the live screen and the chat page (asked by Patrick, 13:45)

## What
A "Tonight in Rovaniemi" strip on `/live` and at the top of `/chat`, built from three open sources:
trains arriving from Helsinki (Digitraffic), tonight's sky (FMI forecast) and northern lights (NOAA Kp
forecast and FMI R-index). One suggestion line links the train and the aurora night to bookable doors from
the town file. Every number shows its source and fetch time. A source that fails is left out. Each source is
cached 10 minutes in the shared store. Same data as JSON at `/api/tonight`. The booking flow, the wallet and
the MCP tools are not touched.

## Proof it works
On the live address: the strip shows real values with sources, `/api/tonight` answers in under 1 second when
cached, and with one source switched off (`TONIGHT_OFF=trains`) the strip still renders.

## Result
Shipped `src/tonight/` (four sources, each behind one function with a timeout, a log line and a zod check), `/api/tonight`, and the strip on `/live` (under the headline) and at the top of `/chat`. Each source is cached 10 minutes in the shared store (`tonight:<source>`); a failed source is not retried for 60 seconds and its line is left out. Ran on findland.app at 13:53: trains IC 35 14:41, IC 23 16:46, IC 25 20:23 (scheduled and estimate, Digitraffic), sky 0 to 96 % cloud, clear from 20:00, -8 to -4 C (FMI), Kp up to 5.0 around 05:00, G1 (NOAA), R-index 30 at Ranua, 73 km (FMI), line "Clear sky and active aurora forecast tonight", each with source link and fetch time. `/api/tonight` cached, 13 calls: 0.21 to 0.42 s, one at 1.14 s (first hit on a new server instance). With a source off (`/live?off=kp`, `/api/tonight?off=trains`, `/chat?off=trains`) the strip renders without that line and the JSON lists it under `left_out`. Booking flow, wallet, MCP tools and `mcp-server/` not touched. Credits in README under "Data sources".

Not faked, but know this before the demo:
- The env flag `TONIGHT_OFF` works in code and locally. I did not set it on Vercel; the live proof used `?off=`, which does the same for one request.
- "Near the station" (within 3 km, geocoded doors in the town file) finds 11 businesses, none claimed. The one claimed business (Koski Plumbing demo) has no address in the town file, so the line says "1 business in Rovaniemi can take a booking request from 16:00". It says "near the station" as soon as a claimed door has coordinates there.
- All 5 northern lights tour doors are unclaimed, so the tours line says "5 listed, 0 take bookings". Bookable ones sort first once claimed.
- "Your train" is the next arrival from Helsinki (IC 35 now, IC 23 after 14:41). "From 16:00" is arrival plus one hour, rounded up; the owner still confirms.
- The clear/cloudy and active/fair/low thresholds are our own rule, written in the JSON under `aurora.rule`.
- The FMI R-index address has no docs page and may change. If it does, that one line disappears.
- `TONIGHT_FAKE=1` shows a fixed sample marked "sample" (off on the live address). No unit tests.
