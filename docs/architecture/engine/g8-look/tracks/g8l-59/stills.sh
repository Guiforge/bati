#!/bin/sh
# usage: stills.sh <outdir> [kitdir]: G8L-59's stills (png --view app --ui app --scale 3 --t 7000) as JPEG: levels 9 to 12
# day and night (state max), 9 and 12 by day (state player), and the heart crops at 6 and 12 (day; 12 also night).
# With the wave 12 judge kit folder, each beside its kit counterpart (kit left, G8L-59 right) as <name>-vs-kit12.jpg,
# and a 360 px phone copy of the full stills. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
out=$1; kit=${2:-}
mkdir -p "$out"
shot() { # name level light state [crop box]
  npm run -s engine -- png --level "$2" --light "$3" --view app --ui app --state "$4" --scale 3 --t 7000 --out "$out/$1.png" >/dev/null || echo "fail $1"
  python3 -I "$(dirname "$0")/still.py" "$out/$1" "$kit" "${5:-}"
}
for n in 09 10 11 12; do for l in day night; do shot "level-$n-$l" "$n" "$l" max; done; done
for n in 09 12; do shot "player-$n-day" "$n" day player; done
shot heart-06-day 6 day max 340,1110,1452,2463
shot heart-12-day 12 day max 340,1110,1452,2463
shot heart-12-night 12 night max 340,1110,1452,2463
