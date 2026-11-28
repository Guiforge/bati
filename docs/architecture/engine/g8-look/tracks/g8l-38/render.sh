#!/bin/sh
# G8L-38: levels 1 3 6 9 10 11 12 by day, 6 and 12 by night, app view with the scrims, state max, into tracks/g8l-38/$1-*. Run from the repo root.
set -e
D=docs/architecture/engine/g8-look/tracks/g8l-38
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
for n in 1 3 6 9 10 11 12; do
  N=$(printf %02d $n)
  npm run -s engine -- png --level $n --light day --view app --ui scrims --out "$D/$1-level-$N-day.png" >/dev/null
done
for n in 6 12; do
  N=$(printf %02d $n)
  npm run -s engine -- png --level $n --light night --view app --ui scrims --out "$D/$1-level-$N-night.png" >/dev/null
done
echo done "$1"
