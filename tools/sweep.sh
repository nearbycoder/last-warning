#!/usr/bin/env bash
# The bot plays many seeds, modes and difficulties at once. Fails if any run stalls.
cd "$(dirname "$0")/.."
{ for s in 1 2 3 4 5 6 7 8; do echo $s 0 1 0; done; for s in 1 2 3; do echo $s 0 0 0; echo $s 0 2 0; done; echo 1 3 1 0; echo 2 3 1 0; echo 1 4 1 7; echo 2 4 2 7; echo 20261229 5 1 7; echo 1 6 1 0; } | xargs -P "${JOBS:-6}" -L 1 node tools/sim.mjs
