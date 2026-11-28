#!/bin/sh
# usage: render80.sh <outdir> : g8l-50/render50.sh's renders (the land alone, FOREST=0, levels 1 to 12, day and night,
# box -820 -460 1560 1160 at 1 px per dp) through lbox.sh, what measure80.py reads. ENGINE_CACHE and TMPDIR as set.
d="$(dirname "$0")"
mkdir -p "$1"
for n in $(seq 1 12); do for l in day night; do
  FOREST=0 "$d/lbox.sh" "$n" "$l" -820 -460 1560 1160 1 "$1/l$(printf %02d "$n")-$l.png"
done; done
