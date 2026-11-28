#!/bin/sh
# G8L-88: still88.sh OUT LEVEL LIGHT [FOCUS]: hero state, t 7000, bear crest; a focus is one pinch (still83.sh).
o=$1 n=$2 l=$3 f=$4
export ENGINE_CACHE=${ENGINE_CACHE:-$HOME/.cache/bati-engine/g8l-88/engine} TMPDIR=$HOME/.cache/bati-engine/g8l-88/tmp
rm -rf "$ENGINE_CACHE/engine-png"
if [ -n "$f" ]; then
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult --level "$n" --light "$l" --state hero \
    --scale 3.45 --zoom 1.15 --focus "$f" --out "$o" >/dev/null
else
  npm run -s engine -- png --view app --ui app --t 7000 --crest bear:adult --level "$n" --light "$l" --state hero \
    --scale 3 --out "$o" >/dev/null
fi
