#!/usr/bin/env bash
# G8L-74 stills: the walking view (zoom 1.15) at 12 player day and night on four buildings and at 6 on the campfire,
# the close views (1.75), the openings at 6 and 12, ready at 6 day and 12 night, selected at 12 day; each a JPEG under
# rounds/g8l-74/, copied to the kit17 dir, and beside its kit16 counterpart.   stills.sh <kit16 dir> <kit17 dir> [only-name]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../../.." && pwd)"
OUT="$ROOT/docs/architecture/engine/g8-look/rounds/g8l-74"
KIT="$1"
KIT17="$2"
ONLY="${3:-}"
RAW="${TMPDIR:-/tmp}/g8l74-raw"
PAIR="$ROOT/docs/architecture/engine/g8-look/tracks/g8l-74/pair.py"
mkdir -p "$OUT" "$RAW"
cd "$ROOT"
shot() { # name level light state scale extra...
  local name=$1 level=$2 light=$3 state=$4 scale=$5; shift 5
  [ -n "$ONLY" ] && [ "$ONLY" != "$name" ] && return 0
  npm run -s engine -- png --level "$level" --light "$light" --view app --ui app --crest bear:adult --state "$state" \
    --scale "$scale" --t 7000 "$@" --out "$RAW/$name.png" >/dev/null
  python3 -I "$PAIR" "$RAW/$name.png" "$OUT" "$name" "$KIT" "$KIT17"
}
for light in day night; do
  for b in windmill druid_grove campfire keep; do
    shot "walk-12-player-$light-$b" 12 "$light" player 3.45 --zoom 1.15 --focus "$b"
  done
done
shot walk-06-player-day-campfire 6 day player 3.45 --zoom 1.15 --focus campfire
shot close-12-heart 12 day player 5.25 --zoom 1.75 --focus campfire
shot close-12-edge 12 day player 5.25 --zoom 1.75 --focus observatory
shot player-06-day 6 day player 3
shot player-12-day 12 day player 3
shot ready-06-day 6 day max 3 --ready 3
shot ready-12-night 12 night max 3 --ready 3
shot selected-12-day-player 12 day player 3 --selected forge
