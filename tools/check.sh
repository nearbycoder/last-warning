#!/usr/bin/env bash
# Everything CI runs. Independent checks run together; a failing one prints its output.
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
tools/build.sh all || exit 1
log="$(mktemp -d)"; trap 'rm -rf "$log"' EXIT; names=(); pids=()
run() { local n=$1; shift; "$@" > "$log/$n" 2>&1 & names+=("$n"); pids+=($!); }
run tests blood test --timeout 120 # wall clock, so a busy machine needs room
run assets node tools/assets-check.mjs
run replays node tools/replay-check.mjs 45
run sweep tools/sweep.sh
run audio node tools/audio-check.mjs --quiet
bad=0
for i in "${!pids[@]}"; do
  if wait "${pids[$i]}"; then echo "ok    ${names[$i]}: $(tail -1 "$log/${names[$i]}")"; else echo "FAIL  ${names[$i]}"; cat "$log/${names[$i]}"; bad=1; fi
done
exit $bad
