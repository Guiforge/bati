#!/usr/bin/env bash
# G8L-82 stills: each frame drawn on the task branch (after) and on g8l/wave17 1a365da6d (before, a throwaway worktree),
# then paired left before, right after, JPEG, into rounds/g8l-82/. Crops are cut from the same frames by pairs82.py.
#   stills.sh <after-root> <before-root> <raw-dir>
set -uo pipefail
AFTER=$1; BEFORE=$2; RAW=$3
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/g8l82/engine} TMPDIR=${TMPDIR:-$HOME/.cache/g8l82/tmp}
mkdir -p "$RAW/after" "$RAW/before" "$TMPDIR"
png() { # side name args...
  local side=$1 name=$2; shift 2
  local root=$AFTER; [ "$side" = before ] && root=$BEFORE
  [ -f "$RAW/$side/$name.png" ] && return
  (cd "$root" && npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult "$@" --out "$RAW/$side/$name.png" >/dev/null) || echo "FAIL $side $name"
}
for side in ${SIDES:-before after}; do
  for n in 9 10 11 12; do png $side "hero-$(printf %02d $n)-day" --level $n --light day --state hero --scale 3; done
  png $side hero-12-night --level 12 --light night --state hero --scale 3
  for n in 10 11 12; do png $side "walk-$n-day-keep" --level $n --light day --state hero --scale 3.45 --zoom 1.15 --focus keep; done
  png $side close-12-heart-day --level 12 --light day --state hero --scale 5.25 --zoom 1.75 --focus campfire
  png $side close-12-heart-night --level 12 --light night --state hero --scale 5.25 --zoom 1.75 --focus campfire
  png $side close-12-heart-max-day --level 12 --light day --state max --scale 5.25 --zoom 1.75 --focus campfire
  png $side close-12-heart-max-night --level 12 --light night --state max --scale 5.25 --zoom 1.75 --focus campfire
done
