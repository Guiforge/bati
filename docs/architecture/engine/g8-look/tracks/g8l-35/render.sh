#!/bin/sh
# G8L-35: levels 9 to 12, day and night, states max and player, app view with the scrims, into tracks/g8l-35/$1-*.
# Run from the root of the tree to draw (the base 92e631777 for "before", this branch for "after"):
#   sh <this branch>/docs/architecture/engine/g8-look/tracks/g8l-35/render.sh before <out dir>
set -e
D=${2:-docs/architecture/engine/g8-look/tracks/g8l-35}
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
for state in max player; do
  for n in 9 10 11 12; do
    for light in day night; do
      N=$(printf %02d $n)
      npm run -s engine -- png --level $n --light $light --state $state --view app --ui scrims \
        --out "$D/$1-level-$N-$state-$light.png" >/dev/null
    done
  done
done
echo done "$1"
