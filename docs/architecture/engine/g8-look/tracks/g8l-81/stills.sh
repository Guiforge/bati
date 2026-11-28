#!/usr/bin/env bash
# G8L-81 stills: renders the judged cases into $1 (png), one engine png per case, as kit17w named them.
set -euo pipefail
out=${1:?raw dir}
mkdir -p "$out"
export ENGINE_CACHE=${ENGINE_CACHE:-/tmp/g8l81/engine} TMPDIR=${TMPDIR:-/tmp/g8l81/tmp}
png() { name=$1; shift; npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$out/$name.png" >/dev/null; echo "$name"; }
for n in 01 03 06 11 12; do png hero-$n-day --level $((10#$n)) --light day --state hero --scale 3; done
png hero-12-night --level 12 --light night --state hero --scale 3
png level-12-day --level 12 --light day --state max --scale 3
png level-12-night --level 12 --light night --state max --scale 3
for b in windmill campfire keep; do png walk-12-hero-day-$b --level 12 --light day --state hero --scale 3.45 --zoom 1.15 --focus $b; done
png walk-12-max-day-windmill --level 12 --light day --state max --scale 3.45 --zoom 1.15 --focus windmill
png walk-06-hero-day-windmill --level 6 --light day --state hero --scale 3.45 --zoom 1.15 --focus windmill
png selected-06-day-hero --level 6 --light day --state hero --scale 3 --selected forge
png selected-12-day-hero --level 12 --light day --state hero --scale 3 --selected forge
png selected-12-day-max-forge --level 12 --light day --state max --scale 3 --selected forge
png selected-12-night-hero-windmill --level 12 --light night --state hero --scale 3 --selected windmill
png selected-12-day-hero-fountain --level 12 --light day --state hero --scale 3 --selected fountain
png ready-12-day --level 12 --light day --state hero --scale 3 --ready 3
