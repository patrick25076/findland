#!/bin/bash
cd "$(dirname "$0")/.."
i=0
for o in "Call of the Wild Tour GR" "The Happy Trail Tour GR" "Born to Run tour GR" "Running with the Pack, 5km Husky tour with a Kennel visit GR"; do
  i=$((i+1))
  scripts/mcp.sh check_availability "{\"businessId\":\"door-osm-node-9191949212\",\"date\":\"2026-12-05\",\"people\":2,\"offer\":\"$o\"}" > data/raw/avail_bear$i.json &
done
wait
for i in 1 2 3 4; do python3 scripts/show.py data/raw/avail_bear$i.json 900 | grep -E '"(offer|name|available|status|note|time|free|seatsLeft|pricePerPerson|readAt)"' ; echo --; done
