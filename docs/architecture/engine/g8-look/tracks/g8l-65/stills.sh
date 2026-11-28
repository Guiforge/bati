#!/bin/sh
# usage: stills.sh <outdir> [kitdir]: G8L-65's stills (png --view app --ui app --scale 3 --t 7000) as JPEG: levels 4 6 8 9
# 10 11 12 day and night (state max), 10 11 12 by day (state player), heart crops at 4 6 8 (day and night) and 12 (day),
# each beside the wave 14 kit counterpart as <name>-vs-kit14.jpg (a heart the kit has no crop of: the kit's full still of
# that level, same box), and a 360 px phone copy of each full still. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
here=docs/architecture/engine/g8-look/tracks/g8l-65
out=$1; kit=${2:-}
mkdir -p "$out"
shot() { # name level light state [crop box]
  npm run -s engine -- png --level "$2" --light "$3" --view app --ui app --state "$4" --scale 3 --t 7000 --out "$out/$1.png" >/dev/null || echo "fail $1"
  w=$(python3 -I -c "import sys; from PIL import Image; print(Image.open(sys.argv[1]).width)" "$out/$1.png")
  python3 -I "$here/still.py" "$out/$1" "$kit" "${5:-}" "$w"
}
for n in 04 06 08 09 10 11 12; do for l in day night; do shot "level-$n-$l" "$n" "$l" max; done; done
for n in 10 11 12; do shot "player-$n-day" "$n" day player; done
for n in 04 06 08; do for l in day night; do shot "heart-$n-$l" "$n" "$l" max 340,1110,1452,2463; done; done
shot heart-12-day 12 day max 340,1110,1452,2463
