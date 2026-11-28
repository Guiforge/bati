#!/bin/sh
# usage: stills.sh <outdir> [kitdir]: G8L-68's stills (png --view app --ui app --scale 3 --t 7000) as JPEG: levels 9 to
# 12 day and night (state max) and by day (state player), each beside the wave 15 kit counterpart as
# <name>-vs-kit15.jpg, and a 360 px phone copy of each. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
here=docs/architecture/engine/g8-look/tracks/g8l-68
out=$1; kit=${2:-}
mkdir -p "$out"
shot() { # name level light state
  npm run -s engine -- png --level "$2" --light "$3" --view app --ui app --state "$4" --scale 3 --t 7000 --out "$out/$1.png" >/dev/null || echo "fail $1"
  python3 -I "$here/still.py" "$out/$1" "$kit" "" 0
}
for n in 09 10 11 12; do for l in day night; do shot "level-$n-$l" "$n" "$l" max; done; shot "player-$n-day" "$n" day player; done
