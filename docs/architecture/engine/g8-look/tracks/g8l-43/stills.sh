#!/bin/sh
# usage: stills.sh <before|after> : the land alone at levels 1, 6, 12 by day and night (the wave 9 terrain judge's
# script, run-terrain.ts.txt and terrain.ts.txt, copied in as .ts for the run), then the full app stills at levels 1, 3,
# 4, 6, 9, 12 by day and night (png --view app --ui scrims --state max; 4 and 9 from round 3). Run from anywhere; writes into this folder.
cd "$(dirname "$0")/../../../../../.." || exit 1
export ENGINE_CACHE="$PWD/.cache/engine" TMPDIR="$PWD/.cache/tmp"
D=docs/architecture/engine/g8-look/tracks/g8l-43
cp "$D/run-terrain.ts.txt" "$D/run-terrain.ts"
cp "$D/terrain.ts.txt" "$D/terrain.ts"
for n in 1 6 12; do for l in day night; do
  N=$(printf %02d "$n")
  npx tsx "$D/terrain.ts" "$n" "$l" "$D/$1-terrain-level-$N-$l.png" >/dev/null 2>&1 || echo "fail terrain $n $l"
done; done
for n in 1 3 4 6 9 12; do for l in day night; do
  N=$(printf %02d "$n")
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --state max --out "$D/$1-level-$N-$l-max.png" >/dev/null || echo "fail $n $l"
done; done
rm -f "$D/run-terrain.ts" "$D/terrain.ts"
echo "stills $1"
