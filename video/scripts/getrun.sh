#!/bin/bash
cd "$(dirname "$0")/.."
mkdir -p public/run
curl -s -m 30 "https://findland.app/api/act/state?id=last" > data/raw/run_state.json
ID=run_da626aec0c36d99e2b30df89957cc49a
for n in step-2 step-3 step-4 step-5 step-6 step-7 step-8 step-9 step-10 step-11 latest; do
  curl -s -m 30 -o public/run/$n.jpg "https://findland.app/api/act/shot?id=$ID&name=$n"
done
file public/run/*.jpg
