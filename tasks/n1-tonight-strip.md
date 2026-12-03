owner: Patrick's agents
status: doing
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
