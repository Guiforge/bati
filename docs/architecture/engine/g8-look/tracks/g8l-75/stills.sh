#!/bin/sh
# usage: stills.sh <outdir>: G8L-75's stills (png --view app --ui app --crest bear:adult --t 7000 --scale 3) as PNG,
# turned to JPEG by sheets.py: player 7 to 12 day, player 12 night, max (level) 10 11 12 day and 12 night.
# ENGINE_CACHE, TMPDIR set; run under scripts/iso/team/heavy.sh.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; mkdir -p "$o"
shot() { # name level light state
  npm run -s engine -- png --level "$2" --light "$3" --view app --ui app --state "$4" --crest bear:adult --scale 3 --t 7000 --out "$o/$1.png" >/dev/null || echo "fail $1"
}
for n in 07 08 09 10 11 12; do shot "player-$n-day" "${n#0}" day player; done
shot player-12-night 12 night player
for n in 10 11 12; do shot "level-$n-day" "$n" day max; done
shot level-12-night 12 night max
