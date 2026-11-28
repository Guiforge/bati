#!/usr/bin/env bash
# G8L-25b: the sheets and stills of this track, from the repo root: bash docs/architecture/engine/g8-look/tracks/g8l-25b/shoot.sh <dir>
# - workers/<name>-zoom: 100 ms steps over two of the worker's periods, x5, cropped round him (worker.ts.txt, run as .ts)
#   workers/<name>-phone: 200 ms over one period at the stills' scale (1.43 px a dp), his building round him
# - films/: 26 frames at 200 ms over one 5 s cycle, `film --scale 1.5 --crop building:<id>`, levels 1, 6, 12, day and night
# - stills/: the app's view, max and player, levels 1, 6, 12, day and night
# Everything is kept as webp (a 100-frame png sheet is 10 MB).
set -euo pipefail
out=${1:?usage: shoot.sh <dir>}
here=$(dirname "$0")
mkdir -p "$out/workers" "$out/films" "$out/stills" .cache
cp "$here/worker.ts.txt" .cache/g8l25b-worker.ts
e() { npm run -s engine -- "$@" > /dev/null; }
webp() { python3 -I -c 'import sys; from PIL import Image; p = sys.argv[1]; Image.open(p).convert("RGB").save(p[:-4] + ".webp", "WEBP", quality=85, method=4)' "$1" && rm "$1"; }
worker() { # level light use period name
  npx tsx .cache/g8l25b-worker.ts "$1" "$2" "$3" "$4" "$out/workers/$5" > /dev/null
  webp "$out/workers/$5-zoom.png"; webp "$out/workers/$5-phone.png"
}
worker 6 day rig.smith.left 1250 smith-l6-day
worker 12 night rig.smith.left 1250 smith-l12-night
worker 1 day rig.drill 2500 soldier-l1-day
worker 1 day rig.elder 5000 elder-l1-day
worker 1 day rig.water.left 5000 water-l1-day
worker 6 day rig.cook 1667 cook-l6-day
worker 12 night rig.stoker.left 2500 stoker-l12-night
worker 12 day rig.wrestlers 5000 wrestlers-l12-day
worker 6 day rig.mower 2500 mower-l6-day
for light in day night; do
  for n in 1 6 12; do
    e png --level "$n" --light "$light" --view app --ui scrims --out "$out/stills/level-$n-$light.png"
    e png --level "$n" --light "$light" --view app --ui scrims --state player --out "$out/stills/player-level-$n-$light.png"
    crops="heroes_hall campfire well"
    [ "$n" -ge 6 ] && crops="$crops forge windmill"
    [ "$n" -ge 12 ] && crops="$crops champion_arena"
    for c in $crops; do
      e film --level "$n" --light "$light" --from 0 --to 5000 --step 200 --scale 1.5 --crop "building:$c" --out "$out/films/film-level-$n-$light-$c.png" && webp "$out/films/film-level-$n-$light-$c.png"
    done
  done
done
rm .cache/g8l25b-worker.ts
