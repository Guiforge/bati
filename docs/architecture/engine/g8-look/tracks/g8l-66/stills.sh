#!/bin/sh
# usage: stills.sh <outdir> <kitdir> : G8L-66's stills (png --view app --ui app --state max --scale 3 --t 7000) of
# levels 3 4 5 6 7 9 10 12, day and night, each saved beside its wave 14 kit still (vs-NN-light.jpg, both at the kit's
# width), the heart of 12 at full 3x beside the kit's (heart-12-light.jpg, found by template matching), and the climb
# strip of 1 to 12 by day at 360 px a level (climb-day.jpg). ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; kit="$2"; mkdir -p "$o"
shot() {
  f="$o/level-$(printf %02d "$1")-$2.png"
  npm run -s engine -- png --level "$1" --light "$2" --view app --ui app --state max --scale 3 --t 7000 --out "$f" >/dev/null || echo "fail $*"
}
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do shot "$n" day; done
for n in 3 4 5 6 7 9 10 12; do shot "$n" night; done
uv run --no-project --with numpy --with pillow --with opencv-python-headless python -I \
  docs/architecture/engine/g8-look/tracks/g8l-66/sheet66.py "$o" "$kit"
