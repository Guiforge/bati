#!/usr/bin/env bash
# G8L-24b: every sheet of the report, from the repo root. Captions are pre-drawn by caption.py (the film draws no
# text); sheets are written as PNG to .cache/sheets, then saved as JPEG (full colour: a 128-colour PNG drops the small
# warm lights at night) next to this script.
set -euo pipefail
D=docs/architecture/engine/g8-look/tracks/g8l-24b
OUT=.cache/sheets
PY="${PY:-python3 -I}"
mkdir -p "$OUT" .cache/cap
cap() { $PY "$D/caption.py" "$1" ".cache/cap/$2.webp" >/dev/null; }
cap "Forge, rank 5" forge
cap "Hall of Heroes, rank 5" heroes_hall
cap "Watchtower, rank 3" watchtower
cap "Castle Wall, rank 6" castle_wall
cap "Champion Arena, rank 9" champion_arena
film() { npm run -s engine -- film "$@" | tail -1; }
for L in day night; do
  film --level 6 --ritual forge:4-5 --caption .cache/cap/forge.webp --from 0 --to 7200 --step 200 --light $L --out $OUT/rank-forge-l6-$L.png
  film --level 6 --ritual heroes_hall:4-5 --caption .cache/cap/heroes_hall.webp --from 0 --to 7200 --step 200 --light $L --out $OUT/rank-heroes-hall-l6-$L.png
  film --level 6 --ritual watchtower:2-3 --caption .cache/cap/watchtower.webp --from 0 --to 7200 --step 200 --light $L --out $OUT/rank-watchtower-l6-$L.png
  film --level 6 --ritual level --caption .cache/cap/castle_wall.webp --from 0 --to 5600 --step 200 --light $L --out $OUT/level-5-6-$L.png
  film --level 9 --ritual level --caption .cache/cap/champion_arena.webp --from 0 --to 4600 --step 200 --light $L --out $OUT/level-8-9-$L.png
  film --level 6 --ritual forge:4-5 --caption .cache/cap/forge.webp --from 3000 --to 5000 --step 100 --scale 0.75 --light $L --out $OUT/reveal-peak-forge-$L.png
done
for f in "$OUT"/*.png; do
  $PY -c "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=88)" "$f" "$D/$(basename "${f%.png}").jpg"
done
ls -la "$D"/*.jpg
