#!/usr/bin/env bash
# G8L-90 stills: the judged cases into $1 (png). Run from the repo root.
set -euo pipefail
out=${1:?raw dir}
mkdir -p "$out"
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l-90} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l-90/tmp}
png() { name=$1; shift; npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$out/$name.png" >/dev/null; echo "$name"; }
# the opening
for n in 01 04 07 08 11 12; do png hero-$n-day --level $((10#$n)) --light day --state hero --scale 3; done
png hero-12-night --level 12 --light night --state hero --scale 3
png max-12-day --level 12 --light day --state max --scale 3
# one pinch (camera zoom 1.15), on the heart and on the windmill
for n in 04 08 12; do for b in campfire windmill; do
  png pinch-$n-day-$b --level $((10#$n)) --light day --state hero --scale 3.45 --zoom 1.15 --focus $b
done; done
for b in campfire windmill keep; do png pinch-12-night-$b --level 12 --light night --state hero --scale 3.45 --zoom 1.15 --focus $b; done
png pinch-12-day-keep --level 12 --light day --state hero --scale 3.45 --zoom 1.15 --focus keep
png pinch-12-max-campfire --level 12 --light day --state max --scale 3.45 --zoom 1.15 --focus campfire
# ready pins
png ready-12-day --level 12 --light day --state hero --scale 3 --ready 3
# the strip at 12: opening (0.69), 1.07 x (0.738, mid hand-over now), 1.2 x (0.828, kit19's middle), one pinch (1.15)
png strip-1-opening --level 12 --light day --state hero --scale 2.07
png strip-2-107 --level 12 --light day --state hero --scale 2.214 --zoom 0.738
png strip-3-120 --level 12 --light day --state hero --scale 2.484 --zoom 0.828
png strip-4-pinch --level 12 --light day --state hero --scale 3.45 --zoom 1.15
