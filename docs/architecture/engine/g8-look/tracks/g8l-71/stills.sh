#!/bin/sh
# usage: stills.sh <outdir> <kitdir> : G8L-71's stills (png --view app --ui app --state max --scale 3 --t 7000), JPEG q85:
# levels 1 3 6 12 day and 1 12 night with --crest bear:adult; 1 and 12 day with --crest stag:legendary and with none.
# Each also as `-vs-kit15` (the wave 15 kit's still left, this one right, both at the kit's 1560 px height) and
# `-phone` (360 px wide); the heart of 1 6 12 day (bear) cropped at full 3x beside the kit's own heart crop when it has
# one. Run from anywhere; ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; kit="$2"; mkdir -p "$o"
shot() { # level light crest tag
  f="$o/level-$(printf %02d "$1")-$2-$4.png"
  if [ "$3" = none ]; then c=""; else c="--crest $3"; fi
  # shellcheck disable=SC2086
  npm run -s engine -- png --level "$1" --light "$2" --view app --ui app --state max --scale 3 --t 7000 $c --out "$f" >/dev/null || echo "fail $*"
  python3 -I docs/architecture/engine/g8-look/tracks/g8l-71/still.py "$f" "$kit/level-$(printf %02d "$1")-$2.jpg"
}
for n in 1 3 6 12; do shot "$n" day bear:adult bear; done
for n in 1 12; do shot "$n" night bear:adult bear; done
for n in 1 12; do shot "$n" day stag:legendary stag; shot "$n" day none none; done
