#!/usr/bin/env bash
# G8L-70 stills: player 6 and 12 day, 12 night, max 12 day, three close views, --ready 3 at 6 and 12 day and 12 night,
# --selected at 12 day (player) and night; each a JPEG under rounds/g8l-70/<pass>/, a 360 px phone copy, and beside its
# kit15 counterpart when given.   stills.sh <pass> [kit15 dir] [only-name]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../../.." && pwd)"
OUT="$ROOT/docs/architecture/engine/g8-look/rounds/g8l-70/$1"
KIT="${2:-}"
ONLY="${3:-}"
RAW="${TMPDIR:-/tmp}/g8l70-raw"
PAIR="$ROOT/docs/architecture/engine/g8-look/tracks/g8l-70/pair.py"
mkdir -p "$OUT" "$RAW"
cd "$ROOT"
shot() { # name level light state scale extra...
  local name=$1 level=$2 light=$3 state=$4 scale=$5; shift 5
  [ -n "$ONLY" ] && [ "$ONLY" != "$name" ] && return 0
  npm run -s engine -- png --level "$level" --light "$light" --view app --ui app --state "$state" --scale "$scale" \
    --t 7000 "$@" --out "$RAW/$name.png" >/dev/null
  python3 -I "$PAIR" "$RAW/$name.png" "$OUT" "$name" "$KIT"
}
shot player-06-day 6 day player 3
shot player-12-day 12 day player 3
shot player-12-night 12 night player 3
shot level-12-day 12 day max 3
# close views: camera zoom 1.75 (the third step), 3 px per screen dp
shot close-12-heart 12 day player 5.25 --zoom 1.75 --focus campfire
shot close-12-edge 12 day player 5.25 --zoom 1.75 --focus observatory
shot close-12-forge 12 day player 5.25 --zoom 1.75 --focus forge
shot ready-06-day 6 day max 3 --ready 3
shot ready-12-day 12 day max 3 --ready 3
shot ready-12-night 12 night max 3 --ready 3
shot selected-12-day-player 12 day player 3 --selected forge
shot selected-12-night 12 night max 3 --selected forge
