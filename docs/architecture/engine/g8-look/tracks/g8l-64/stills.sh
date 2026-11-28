#!/usr/bin/env bash
# G8L-64 stills: levels 1, 6, 12 day (max and player), 12 night, --ready 3 at 1, 6, 12 day and 12 night, --selected at 6
# and 12 day; each as a JPEG under rounds/g8l-64/, a 360 px phone copy, and beside its kit14 counterpart when given.
#   stills.sh <kit14 dir>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../../.." && pwd)"
OUT="$ROOT/docs/architecture/engine/g8-look/rounds/g8l-64"
KIT="${1:-}"
RAW="${TMPDIR:-/tmp}/g8l64-raw"
mkdir -p "$OUT" "$RAW"
cd "$ROOT"
shot() { # name level light state extra...
  local name=$1 level=$2 light=$3 state=$4; shift 4
  npm run -s engine -- png --level "$level" --light "$light" --view app --ui app --state "$state" --scale 3 --t 7000 \
    "$@" --out "$RAW/$name.png" >/dev/null
  python3 -I "$ROOT/docs/architecture/engine/g8-look/tracks/g8l-64/pair.py" "$RAW/$name.png" "$OUT" "$name" "$KIT"
}
shot level-01-day 1 day max
shot level-06-day 6 day max
shot level-12-day 12 day max
shot player-01-day 1 day player
shot player-06-day 6 day player
shot player-12-day 12 day player
shot level-12-night 12 night max
shot ready-01-day 1 day max --ready 3
shot ready-06-day 6 day max --ready 3
shot ready-12-day 12 day max --ready 3
shot ready-12-night 12 night max --ready 3
shot selected-06-day 6 day max --selected forge
shot selected-12-day 12 day max --selected forge
# pass 2: the building panel mock (--selected under --ui app), player state and max
shot selected-06-day-player 6 day player --selected forge
shot selected-12-day-player 12 day player --selected forge
# pass 2: close views where the plaques show (camera zoom 1.75, the third step), the heart and an edge
close() { # name focus
  npm run -s engine -- png --level 12 --light day --view app --ui app --state player --scale 5.25 --t 7000 \
    --zoom 1.75 --focus "$2" --out "$RAW/$1.png" >/dev/null
  python3 -I "$ROOT/docs/architecture/engine/g8-look/tracks/g8l-64/pair.py" "$RAW/$1.png" "$OUT" "$1" ""
}
close close-12-heart campfire
close close-12-edge observatory
