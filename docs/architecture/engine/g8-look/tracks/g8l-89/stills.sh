#!/usr/bin/env bash
# G8L-89 stills: the judged frames into $1 (png), as kit19 named them.
set -euo pipefail
out=${1:?raw dir}
mkdir -p "$out"
cd "$(dirname "$0")/../../../../../.."
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l-89/cache} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l-89/tmp}
png() { name=$1; shift; npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$out/$name.png" >/dev/null; echo "$name"; }
for n in 04 05 08 09 10 11 12; do png hero-$n-day --level $((10#$n)) --light day --state hero --scale 3; done
png hero-09-night --level 9 --light night --state hero --scale 3
png hero-12-night --level 12 --light night --state hero --scale 3
png close-12-heart --level 12 --light day --state hero --scale 5.25 --zoom 1.75 --focus campfire
png walk-09-hero-day-watchtower --level 9 --light day --state hero --scale 3.45 --zoom 1.15 --focus watchtower
for l in day night; do png walk-12-hero-$l-keep --level 12 --light $l --state hero --scale 3.45 --zoom 1.15 --focus keep; done
