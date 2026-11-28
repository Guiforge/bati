#!/usr/bin/env bash
# G8L-19b: the films and stills of this track, from the repo root: bash docs/architecture/engine/g8-look/tracks/g8l-19b/shoot.sh <dir>
set -euo pipefail
out=${1:?usage: shoot.sh <dir>}
mkdir -p "$out"
e() { npm run -s engine -- "$@" > /dev/null; }
for light in day night; do
  for n in 1 6 12; do
    e png --level "$n" --light "$light" --view app --ui scrims --out "$out/level-$n-$light.png"
    e png --level "$n" --light "$light" --view app --ui scrims --state player --out "$out/player-level-$n-$light.png"
    crops="building:heroes_hall building:campfire bridge:water.bridge@2,2"
    [ "$n" -ge 6 ] && crops="$crops building:forge building:windmill"
    [ "$n" -ge 12 ] && crops="$crops building:high_road"
    for c in $crops; do
      name=${c#*:}; name=${name%%@*}; name=${name//./_}
      e film --level "$n" --light "$light" --from 0 --to 5000 --step 625 --scale 1.5 --crop "$c" --out "$out/film-level-$n-$light-$name.png"
    done
  done
done
