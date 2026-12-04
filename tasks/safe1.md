owner: Patrick's agent safe1
status: doing
folders: src/safe (new), src/app/api/mcp, src/outreach, src/owner-channel/router, src/services, src/app/demo-business/reset, tasks/safe1.md, tasks/NOTE-for-mcp-server-safe1.md
on the demo path: the stage phone call (kept behind a switch), and every stranger's call to the connector

## What
Make the public connector safe for strangers. A request for a real business never starts a phone call, a form
fill or an email: request_booking answers with a booking plan (status handoff). Phone calls stay for the team's
demo businesses, only while "stage calls" is on at /demo-business/reset. Limits per caller on /api/mcp.

## Proof it works
Tests in src/safe, and the live connector: request_booking on a real Rovaniemi business returns a plan and the
owner's phone stays silent.

## Result
(in progress)
