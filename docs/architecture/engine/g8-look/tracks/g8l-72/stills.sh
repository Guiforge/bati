#!/bin/sh
# usage: stills.sh <outdir>: G8L-72's stills (png --view app --ui app --scale 3 --t 7000, no crest) as JPEG q85: levels
# 10 11 12 day and night (max) and day (player). Each also `-phone` (360 px wide) and `-vs-g8l68` (G8L-68's still of
# that level left). ENGINE_CACHE, TMPDIR set.
cd "$(dirname "$0")/../../../../../.." || exit 1
here=docs/architecture/engine/g8-look/tracks/g8l-72
o="$1"; mkdir -p "$o"
shot() { # name level light state crest
  if [ "$5" = none ]; then c=""; else c="--crest $5"; fi
  # shellcheck disable=SC2086
  npm run -s engine -- png --level "$2" --light "$3" --view app --ui app --state "$4" --scale 3 --t 7000 $c --out "$o/$1.png" >/dev/null || echo "fail $1"
  python3 -I "$here/still.py" "$o/$1.png"
}
for n in 10 11 12; do
  for l in day night; do shot "level-$n-$l" "$n" "$l" max none; done
  shot "player-$n-day" "$n" day player none
done
