#!/usr/bin/env bash
# G8L-93 stills: kit20's names for the judged cases into $1 (png; walk-* also as kit20's montages), from the repo root.
set -euo pipefail
out=${1:?raw dir}
mkdir -p "$out"
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l-93/cache} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l-93/tmp}
png() { name=$1; shift; [ -f "$out/$name.png" ] || npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$out/$name.png" >/dev/null; echo "$name"; }
for n in 08 10 12; do png hero-$n-day --level $((10#$n)) --light day --state hero --scale 3; done
png ready-06-day --level 6 --light day --state hero --scale 3 --ready 3
png ready-12-day --level 12 --light day --state hero --scale 3 --ready 3
png close-12-heart --level 12 --light day --state hero --scale 5.25 --zoom 1.75 --focus campfire
png half-12-hero-day --level 12 --light day --state hero --scale 3.21 --zoom 1.07
png strip-1-opening --level 12 --light day --state hero --scale 2.07
png strip-2-half --level 12 --light day --state hero --scale 2.484 --zoom 0.828
png strip-3-pinch --level 12 --light day --state hero --scale 3.45 --zoom 1.15
# one pinch, kit20's walk sets (montaged below as kit20 does)
walk() { # level state light zoom buildings...
  local L=$1 ST=$2 LI=$3 Z=$4; shift 4
  local LL; LL=$(printf %02d "$L"); local frames=()
  for b in "$@"; do
    png "walk-$LL-$ST-$LI-$b" --level "$L" --light "$LI" --state "$ST" --scale 3.45 --zoom "$Z" --focus "$b"
    frames+=("$out/walk-$LL-$ST-$LI-$b.png")
  done
  magick montage "${frames[@]}" -tile ${#frames[@]}x1 -geometry 620x+6+0 -background '#121010' "$out/walk-$LL-$ST-$LI.png"
}
walk 4 hero day 1.2 farm forge
walk 6 hero day 1.15 windmill druid_grove campfire armory
for c in "8 hero day" "12 hero day" "12 hero night" "12 max day"; do
  set -- $c; walk "$1" "$2" "$3" 1.15 windmill druid_grove campfire keep
done
# the legibility pair: a "2/3" (armory, hero 5) and a "9" (hero 12) at one pinch
png coin-05-armory --level 5 --light day --state hero --scale 3.45 --zoom 1.15 --focus armory
png coin-12-well --level 12 --light day --state hero --scale 3.45 --zoom 1.15 --focus well
