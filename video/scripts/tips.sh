#!/bin/bash
cd "$(dirname "$0")/.."
i=0
while IFS= read -r q; do
  i=$((i+1))
  scripts/mcp.sh local_tips "{\"question\":\"$q\"}" > data/raw/tips_q$i.json &
done <<'EOF'
how do I get from the airport to the city and Santa Claus Village without a car
what should I wear and what mistakes do people make with the cold
is the northern lights tour worth it and what goes wrong
what to know before booking a husky safari or reindeer ride
is Santa Claus Village worth it and how to avoid the crowds
what is overpriced or a tourist trap in Rovaniemi
EOF
wait
python3 scripts/tips.py
