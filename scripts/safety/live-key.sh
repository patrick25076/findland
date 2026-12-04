#!/bin/bash
# Live check of the stage key. Reads the key from .env.local into a variable and never prints it.
# Run from the worktree root. Presses nothing: only loads pages and sends bodies that fail validation.
ENVF=${ENVF:-.env.local}
K=$(grep -m1 '^STAGE_KEY=' "$ENVF" 2>/dev/null | cut -d= -f2- | tr -d '"'"'"'\r')
if [ -z "$K" ]; then echo "no STAGE_KEY in $ENVF"; exit 1; fi
echo "key found in $ENVF: yes, ${#K} characters"
D=/tmp/claude-1000/s/700679936929/scratchpad
B=https://findland.app
J=$D/livejar.txt
rm -f $J
curl -s -m 30 -o $D/l1.html -w "/stage without key: %{http_code}\n" "$B/stage?next=/demo-business/reset"
grep -o 'Stage key\|team pages are closed' $D/l1.html | head -1
curl -s -m 30 -o $D/l2.html $B/demo-business/reset
echo "reset page without key: switch shown $(grep -c 'ON for 30 minutes' $D/l2.html), sends to /stage $(grep -c 'stage?next' $D/l2.html)"
curl -s -m 30 -o $D/l3.html -w "wrong key: %{http_code}\n" -X POST $B/stage --form-string "key=wrong-wrong-wrong-wrong" --form-string "next=/demo-business/reset"
curl -s -m 30 -c $J -o /dev/null -w "right key: %{http_code} -> %{redirect_url}\n" -X POST $B/stage --form-string "key=$K" --form-string "next=/demo-business/reset"
curl -s -m 30 -b $J -o $D/l4.html -w "reset page with the cookie: %{http_code}\n" $B/demo-business/reset
echo "switch shown: $(grep -c 'ON for 30 minutes' $D/l4.html), state: $(grep -o 'OFF. No request can ring any phone\|ON until [0-9:]*' $D/l4.html | head -1)"
curl -s -m 30 -o $D/l5.txt -w "POST /api/demo/reset bad body, no key: %{http_code}\n" -X POST $B/api/demo/reset -H 'content-type: application/json' -d '{"credits":-1}'
curl -s -m 30 -b $J -o $D/l5.txt -w "POST /api/demo/reset bad body, cookie: %{http_code}\n" -X POST $B/api/demo/reset -H 'content-type: application/json' -d '{"credits":-1}'
curl -s -m 30 -H "x-stage-key: $K" -o $D/l5.txt -w "POST /api/demo/reset bad body, header: %{http_code}\n" -X POST $B/api/demo/reset -H 'content-type: application/json' -d '{"credits":-1}'
curl -s -m 30 -b $J -o $D/l6.html $B/claim/door-demo-husky
echo "owner page with the cookie: payment field shown $(grep -c 'howToPay' $D/l6.html)"
rm -f $J
