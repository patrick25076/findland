#!/usr/bin/env bash
# Keeps the voice service up without a terminal: restarts it if it exits, logs to /tmp/voice.log.
cd "$(dirname "$0")/.." || exit 1
LOG="${VOICE_LOG:-/tmp/voice.log}"
while true; do
  echo "[run] $(date -Is) starting voice service in $PWD" >>"$LOG"
  node --env-file-if-exists=.env.local --import tsx voice/server.ts >>"$LOG" 2>&1 </dev/null
  echo "[run] $(date -Is) voice service exited with $?, restarting in 2s" >>"$LOG"
  sleep 2
done
