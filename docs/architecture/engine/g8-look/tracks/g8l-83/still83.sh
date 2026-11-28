#!/bin/sh
# G8L-83: one app still. still83.sh OUT LEVEL LIGHT [FOCUS]: hero state, t 7000, bear crest; a focus is one pinch.
o=$1 n=$2 l=$3 f=$4
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l83/engine} TMPDIR=${TMPDIR:-$HOME/.cache/bati-engine/g8l83/tmp}
rm -rf "$ENGINE_CACHE/engine-png"
if [ -n "$f" ]; then
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult --level "$n" --light "$l" --state hero \
    --scale 3.45 --zoom 1.15 --focus "$f" --out "$o" >/dev/null
else
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult --level "$n" --light "$l" --state hero \
    --scale 3 --out "$o" >/dev/null
fi
