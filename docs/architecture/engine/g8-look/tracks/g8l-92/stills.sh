#!/usr/bin/env bash
# G8L-92 stills: the judged frames into $1 (png), as kit20 named them. Optional $2: a space-separated subset of names.
set -euo pipefail
out=${1:?raw dir}
only=" ${2:-} "
mkdir -p "$out"
cd "$(dirname "$0")/../../../../../.."
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l-92/cache} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l-92/tmp}
png() {
  name=$1; shift
  [ "$only" = "  " ] || [[ "$only" == *" $name "* ]] || return 0
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$out/$name.png" >/dev/null; echo "$name"
}
for n in 04 05 07 08 09 10 11 12; do png hero-$n-day --level $((10#$n)) --light day --state hero --scale 3; done
png hero-09-night --level 9 --light night --state hero --scale 3
png walk-09-hero-day-watchtower --level 9 --light day --state hero --scale 3.45 --zoom 1.15 --focus watchtower
png walk-12-hero-day-keep --level 12 --light day --state hero --scale 3.45 --zoom 1.15 --focus keep
png walk-12-hero-night-keep --level 12 --light night --state hero --scale 3.45 --zoom 1.15 --focus keep
png strip-1 --level 12 --light day --state hero --scale 2.07
png strip-2 --level 12 --light day --state hero --scale 2.484 --zoom 0.828
png strip-3 --level 12 --light day --state hero --scale 3.45 --zoom 1.15
png half-12-hero-day --level 12 --light day --state hero --scale 3.21 --zoom 1.07
png close-12-edge --level 12 --light day --state hero --scale 5.25 --zoom 1.75 --focus observatory
