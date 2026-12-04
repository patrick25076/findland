#!/bin/bash
# availability for tomorrow, all husky doors, 2 people
cd "$(dirname "$0")/.."
for d in door-huskypark-fi door-polarlapland-com door-babahusky-com door-huskypoint-fi door-rovanieminorthernlightstours-com; do
  scripts/mcp.sh check_availability "{\"businessId\":\"$d\",\"date\":\"2026-12-05\",\"people\":2,\"offer\":\"husky safari\"}" > data/raw/avail_$d.json &
done
wait
