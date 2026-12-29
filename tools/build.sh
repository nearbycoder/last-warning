#!/usr/bin/env bash
# Builds dist/game.wasm, dist/audio.wasm and copies the web host and assets beside them.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
: "${BLOOD_CC:=$(ls /opt/homebrew/opt/llvm*/bin/clang 2>/dev/null | tail -1 || command -v clang)}"
: "${BLOOD_WASM_LD:=$(ls /opt/homebrew/opt/lld*/bin/wasm-ld 2>/dev/null | tail -1 || command -v wasm-ld)}"
export BLOOD_CC BLOOD_WASM_LD
mkdir -p dist
# BLOOD_CPU is for native code. Left set, it would also turn off SIMD in the browser's copy.
wasm() { env -u BLOOD_CPU blood build "$1" -o "dist/$2.wasm" --emit cdylib --target wasm32-unknown-unknown; }
case "${1:-all}" in
  game) wasm lw.root game ;;
  audio) wasm synth.root audio ;;
  web) ;;
  # Side by side is faster, but both share one compiler store and the later can cancel the earlier: run that one again alone.
  all) wasm lw.root game & a=$!; wasm synth.root audio & b=$!; ra=0; rb=0; wait $a || ra=1; wait $b || rb=1
       if [ $ra = 1 ]; then wasm lw.root game; fi; if [ $rb = 1 ]; then wasm synth.root audio; fi ;;
esac
if [ -d web ]; then cp -R web/. dist/; fi
if [ -d shaders ]; then mkdir -p dist/shaders; cp shaders/*.wgsl dist/shaders/ 2>/dev/null || true; fi
mkdir -p dist/assets; cp assets/generated/*.glb dist/assets/
# Static hosts rarely compress models, so ship a copy that already is. The loader unpacks it, or takes the plain one.
for f in dist/assets/*.glb; do { [ -s "$f.gz" ] && gzip -dc "$f.gz" | cmp -s - "$f"; } || gzip -9nc "$f" > "$f.gz"; done
# The licences travel with the files they cover.
cp LICENSE LICENSE-ASSETS.md NOTICE.md dist/; mkdir -p dist/licenses; cp licenses/* dist/licenses/
