#!/usr/bin/env bash
# G8L-85 stills, drawn on this branch into <raw-dir>; pairs85.py lays them beside kit18's frames.
#   stills.sh <raw-dir>
set -uo pipefail
RAW=$1
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l85/engine} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l85/tmp}
mkdir -p "$RAW" "$TMPDIR"
png() { # name args...
  local name=$1; shift
  [ -f "$RAW/$name.png" ] && return
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$RAW/$name.png" >/dev/null || echo "FAIL $name"
}
png hero-12-day --level 12 --light day --state hero --scale 3
png hero-12-night --level 12 --light night --state hero --scale 3
png level-12-day --level 12 --light day --state max --scale 3
png hero-08-day --level 8 --light day --state hero --scale 3
for b in farm barn fountain windmill quarry keep armory well castle_wall tent; do
  png "close-12-hero-day-$b" --level 12 --light day --state hero --scale 3.45 --zoom 2.2 --focus "$b"
done
for b in farm barn fountain quarry; do
  png "close-12-hero-night-$b" --level 12 --light night --state hero --scale 3.45 --zoom 2.2 --focus "$b"
done
png close-08-hero-day-keep --level 8 --light day --state hero --scale 3.45 --zoom 2.2 --focus keep
png close-10-hero-day-well --level 10 --light day --state hero --scale 3.45 --zoom 2.2 --focus well
