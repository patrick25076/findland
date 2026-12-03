#!/usr/bin/env bash
# Expose the local server through a Cloudflare quick tunnel, for a Claude or ChatGPT custom connector.
# The quick tunnel's address is only known once it starts, so the server is restarted with that address as its one
# public URL (it refuses any other Host). Ctrl-C stops the tunnel and puts the server back on localhost.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v cloudflared >/dev/null || { echo "cloudflared is not installed (brew install cloudflared)."; exit 1; }
PORT="${FINDLAND_PORT:-8080}"
LOG=.tunnel.log
: > "$LOG"
cloudflared tunnel --no-autoupdate --url "http://localhost:${PORT}" >"$LOG" 2>&1 &
PID=$!
cleanup() {
  kill "$PID" 2>/dev/null || true
  echo "Tunnel stopped. Server back on http://localhost:${PORT}."
  FINDLAND_PUBLIC_URL="http://localhost:${PORT}" docker compose up -d --no-build >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM
URL=""
for _ in $(seq 1 60); do
  URL=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -1 || true)
  [ -n "$URL" ] && break
  sleep 1
done
[ -n "$URL" ] || { echo "No tunnel address after 60 s; see $LOG."; exit 1; }
FINDLAND_PUBLIC_URL="$URL" docker compose up -d
echo
echo "Paste this into Claude (Settings > Connectors > Add custom connector) or ChatGPT (developer mode):"
echo "  ${URL}/mcp"
echo "Preview: ${URL}/preview   Health: ${URL}/healthz"
echo "Ctrl-C stops the tunnel."
wait "$PID"
