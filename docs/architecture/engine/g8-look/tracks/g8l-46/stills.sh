#!/bin/sh
# usage: stills.sh : the land alone and the full app still at levels 1, 6, 12 by day, at --scale 2 (2.82 px per phone dp),
# with g8l-43's terrain-only runner (run-terrain.ts.txt, terrain.ts.txt copied in as .ts for the run). Writes into ~/.cache/bati-art-loop/iso/g8l-46/stills/ (over 2 MB each: kept out of the repo).
cd "$(dirname "$0")/../../../../../.." || exit 1
export ENGINE_CACHE="$PWD/.cache/engine" TMPDIR="$PWD/.cache/tmp"
S=docs/architecture/engine/g8-look/tracks/g8l-43
D="$HOME/.cache/bati-art-loop/iso/g8l-46/stills"
mkdir -p "$D"
cp "$S/run-terrain.ts.txt" "$S/run-terrain.ts"
sed 's/"--state", "max", "--out"/"--state", "max", "--scale", "2", "--out"/' "$S/terrain.ts.txt" > "$S/terrain2.ts"
for n in 1 6 12; do
  N=$(printf %02d "$n")
  npx tsx "$S/terrain2.ts" "$n" day "$D/terrain-level-$N-day-x2.png" || echo "fail terrain $n"
  npm run -s engine -- png --level "$n" --light day --view app --ui scrims --state max --scale 2 --out "$D/level-$N-day-max-x2.png" >/dev/null || echo "fail $n"
done
rm -f "$S/run-terrain.ts" "$S/terrain2.ts"
echo "stills done"
