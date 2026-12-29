#!/usr/bin/env bash
# Build the Bloodshot asset library: pins a Bloodshot checkout in .bloodshot/, compiles bloodshot/*.blood
# against it, and writes assets/generated/*.glb. Re-runs only when a source changed (use --force to override).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REV="4c150a2084b316c524710b5153d3b8eea8181e55"
BS="$ROOT/.bloodshot"
if [[ ! -d "$BS/.git" ]]; then
  git init -q "$BS"
  git -C "$BS" remote add origin https://github.com/anomalyco/bloodshot
fi
if [[ "$(git -C "$BS" rev-parse HEAD 2>/dev/null || true)" != "$REV" ]]; then
  git -C "$BS" fetch -q --depth 1 origin "$REV"
  git -C "$BS" checkout -q --force "$REV"
fi
[[ -d "$BS/.toolchain" && -d "$BS/pkg" ]] || (cd "$BS" && ./scripts/bloodshot setup --no-oidn)
STAMP="$(cat "$ROOT"/bloodshot/*.blood "$ROOT"/engine/animation/skeleton.blood "$0" | shasum -a 256 | cut -d' ' -f1)"
OUT="$ROOT/assets/generated"
if [[ "${1:-}" != "--force" && -f "$OUT/.stamp" && "$(cat "$OUT/.stamp")" == "$STAMP" ]]; then echo "assets: up to date"; exit 0; fi
mkdir -p "$BS/lw" "$OUT"
rsync -a --delete --include='*.blood' --exclude='*' "$ROOT/bloodshot/" "$BS/lw/"
cp "$ROOT/engine/animation/skeleton.blood" "$BS/lw/skeleton.blood"
grep -q '"lw"' "$BS/workspace.blood" || { sed -i.bak 's|"src",|"src",\n        "lw",|' "$BS/workspace.blood"; rm -f "$BS/workspace.blood.bak"; }
BLOOD="$(ls -d "$BS"/.toolchain/blood-*/bin/blood | head -1)"
cd "$BS"
"$BLOOD" build lw_assets.main -o target/lw_assets
# Each group is its own process; characters are independent of each other.
pids=()
for g in set arms vale enforcer runner duelist warden maitre; do ./target/lw_assets "$OUT" "$g" 2> "$OUT/.$g.log" & pids+=($!); done
fail=0; for p in "${pids[@]}"; do wait "$p" || fail=1; done
cat "$OUT"/.*.log; rm -f "$OUT"/.*.log
[[ $fail == 0 ]] || exit 1
echo "$STAMP" > "$OUT/.stamp"
