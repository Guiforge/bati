#!/usr/bin/env bash
# G8L-87 stills: renders the judged cases into $1 (png), as kit18 named them, plus the three-frame strip at 12.
set -euo pipefail
out=${1:?raw dir}
mkdir -p "$out"
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l87/cache} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l87/tmp}
png() { name=$1; shift; npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$out/$name.png" >/dev/null; echo "$name"; }
for n in 01 03 06 09 11 12; do png hero-$n-day --level $((10#$n)) --light day --state hero --scale 3; done
for n in 06 12; do png hero-$n-night --level $((10#$n)) --light night --state hero --scale 3; done
png level-12-day --level 12 --light day --state max --scale 3
for l in day night; do
  for b in windmill campfire keep watchtower; do png walk-12-hero-$l-$b --level 12 --light $l --state hero --scale 3.45 --zoom 1.15 --focus $b; done
  for b in campfire armory; do png walk-06-hero-$l-$b --level 6 --light $l --state hero --scale 3.45 --zoom 1.15 --focus $b; done
done
png walk-12-max-day-campfire --level 12 --light day --state max --scale 3.45 --zoom 1.15 --focus campfire
# the strip: opening (0.69), half a pinch (1.2 x, coins and medals both at half), one pinch (1.15), each 3 px per screen dp
png strip-1-opening --level 12 --light day --state hero --scale 2.07
png strip-2-half --level 12 --light day --state hero --scale 2.484 --zoom 0.828
png strip-3-pinch --level 12 --light day --state hero --scale 3.45 --zoom 1.15
