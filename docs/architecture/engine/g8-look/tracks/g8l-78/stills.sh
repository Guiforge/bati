#!/usr/bin/env bash
# G8L-78 stills: the building panel (`--ui app --selected`) in each state, raw PNGs into <raw dir>.
#   stills.sh <raw dir>     then pair.py <before dir> <after dir> <out dir> [kit17 dir]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../../.." && pwd)"
RAW="$1"
mkdir -p "$RAW"
cd "$ROOT"
shot() { # name level light state building
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult --level "$2" --light "$3" \
    --state "$4" --scale 3 --selected "$5" --out "$RAW/$1.png" >/dev/null
}
shot selected-06-player-day-forge 6 day player forge
shot selected-12-player-day-forge 12 day player forge
shot selected-12-max-day-forge 12 day max forge
shot selected-12-player-day-campfire 12 day player campfire
shot selected-12-max-day-campfire 12 day max campfire
shot selected-12-max-day-dragon_lair 12 day max dragon_lair
shot selected-12-player-day-armory 12 day player armory
shot selected-12-player-day-keep 12 day player keep
shot selected-12-player-night-windmill 12 night player windmill
