#!/bin/sh
# G8L-21c: after renders of levels 9 to 12, day and night, single-level PNGs in round3/ (before-NN-light.png are the
# base e09eaa1c2, converted from ../before/). Run from the repository root.
set -e
D=docs/architecture/engine/g8-look/tracks/g8l-21/round3
for n in 9 10 11 12; do
  for l in day night; do
    npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --out "$D/after-$(printf %02d "$n")-$l.png" >/dev/null
  done
done
