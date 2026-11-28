#!/bin/sh
# G8L-26: the 12 levels by day, 1/6/9/12 by night and in the player state, into tracks/g8l-26/$1. Run from the repo root.
# (the renders kept here were converted to webp afterwards: magick <png> -quality 82 <webp>)
set -e
D=docs/architecture/engine/g8-look/tracks/g8l-26/$1
mkdir -p "$D"
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do
  N=$(printf %02d $n)
  npm run -s engine -- png --level $n --light day --view app --ui scrims --out "$D/level-$N-day.png" >/dev/null
done
for n in 1 6 9 12; do
  N=$(printf %02d $n)
  npm run -s engine -- png --level $n --light night --view app --ui scrims --out "$D/level-$N-night.png" >/dev/null
  npm run -s engine -- png --level $n --light day --view app --ui scrims --state player --out "$D/level-$N-player.png" >/dev/null
done
echo done "$D"
