#!/bin/bash
# usage: mcp.sh tool 'json-args'
curl -s -m 60 https://findland.app/api/mcp -H 'content-type: application/json' -H 'accept: application/json,text/event-stream' -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$1\",\"arguments\":${2:-{\}}}}" | sed -n 's/^data: //p'
