#!/usr/bin/env bash
# Keeps the live voice service up without a terminal: restarts it if it exits, logs to /tmp/talk.log.
cd "$(dirname "$0")" || exit 1
LOG="${TALK_LOG:-/tmp/talk.log}"
while true; do
  echo "[run] $(date -Is) starting live voice service" >>"$LOG"
  uv run python server.py >>"$LOG" 2>&1 </dev/null
  echo "[run] $(date -Is) live voice service exited with $?, restarting in 2s" >>"$LOG"
  sleep 2
done
