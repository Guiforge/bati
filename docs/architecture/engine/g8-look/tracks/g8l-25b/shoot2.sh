#!/usr/bin/env bash
# G8L-25b pass 2: sheets of the four kept workers and the soldier trial, day and night, zoomed and at phone size, and
# the whole-map stills. From the repo root: bash docs/architecture/engine/g8-look/tracks/g8l-25b/shoot2.sh <dir>
set -euo pipefail
out=${1:?usage: shoot2.sh <dir>}
here=$(dirname "$0")
mkdir -p "$out/workers" "$out/stills" .cache
cp "$here/worker.ts.txt" .cache/g8l25b-worker.ts
e() { npm run -s engine -- "$@" > /dev/null; }
webp() { python3 -I -c 'import sys; from PIL import Image; p = sys.argv[1]; im = Image.open(p).convert("RGB"); im.save(p[:-4] + ".webp", "WEBP", quality=82, method=4)' "$1" && rm "$1"; }
worker() { # level light use period name
  npx tsx .cache/g8l25b-worker.ts "$1" "$2" "$3" "$4" "$out/workers/$5" > /dev/null
  webp "$out/workers/$5-zoom.png"; webp "$out/workers/$5-phone.png"
}
for light in day night; do
  worker 6 "$light" rig.smith.left 1250 "smith-l6-$light"
  worker 1 "$light" rig.water.left 5000 "water-l1-$light"
  worker 6 "$light" rig.cook 1667 "cook-l6-$light"
  worker 12 "$light" rig.stoker.left 2500 "stoker-l12-$light"
  worker 1 "$light" rig.spar 2500 "soldier-l1-$light"
  for n in 1 6 12; do
    e png --level "$n" --light "$light" --view app --ui scrims --out "$out/stills/level-$n-$light.png"
    e png --level "$n" --light "$light" --view app --ui scrims --state player --out "$out/stills/player-level-$n-$light.png"
  done
done
rm .cache/g8l25b-worker.ts
