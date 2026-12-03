#!/usr/bin/env bash
# Keeps the voice bridge up without a terminal: restarts it if it exits, logs to /tmp/bridge.log.
cd "$(dirname "$0")" || exit 1
LOG="${BRIDGE_LOG:-/tmp/bridge.log}"
while true; do
  echo "[run] $(date -Is) starting voice bridge" >>"$LOG"
  uv run python -m voicelab.bridge.app >>"$LOG" 2>&1 </dev/null
  echo "[run] $(date -Is) voice bridge exited with $?, restarting in 2s" >>"$LOG"
  sleep 2
done
