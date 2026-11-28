#!/usr/bin/env bash
# G8L-25: the sheets and stills of this track, from the repo root: bash docs/architecture/engine/g8-look/tracks/g8l-25/shoot.sh <dir>
# Films: 26 frames at 200 ms steps over one full 5 s cycle (frame 5000 closes the loop on frame 0). Stills: the app's
# view, max and player. The forge, the well and the windmill crop only where the level has them.
set -euo pipefail
out=${1:?usage: shoot.sh <dir>}
mkdir -p "$out"
e() { npm run -s engine -- "$@" > /dev/null; }
# films are kept as webp (a 26-frame png sheet is 3 MB)
webp() { python3 -I -c 'import sys; from PIL import Image; p = sys.argv[1]; Image.open(p).convert("RGB").save(p[:-4] + ".webp", "WEBP", quality=85, method=4)' "$1" && rm "$1"; }
for light in day night; do
  for n in 1 6 12; do
    e png --level "$n" --light "$light" --view app --ui scrims --out "$out/level-$n-$light.png"
    e png --level "$n" --light "$light" --view app --ui scrims --state player --out "$out/player-level-$n-$light.png"
    crops="heroes_hall campfire well training_dummy"
    [ "$n" -ge 6 ] && crops="$crops forge windmill fountain"
    [ "$n" -ge 12 ] && crops="$crops champion_arena"
    for c in $crops; do
      e film --level "$n" --light "$light" --from 0 --to 5000 --step 200 --scale 1.5 --crop "building:$c" --out "$out/film-level-$n-$light-$c.png" && webp "$out/film-level-$n-$light-$c.png"
    done
    e film --level "$n" --light "$light" --from 0 --to 5000 --step 200 --scale 0.4 --crop "terrain:terrain_12@2,1" --out "$out/film-level-$n-$light-river.png" && webp "$out/film-level-$n-$light-river.png"
  done
done
