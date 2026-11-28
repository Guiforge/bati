#!/usr/bin/env bash
# G8L-41 stills: stills.sh <before|after>, png --view app --ui scrims, state max. Run from the repo root.
set -u
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
mkdir -p "$TMPDIR"
out=docs/architecture/engine/g8-look/tracks/g8l-41
shot() { # tag level light
  local f="$out/$1-level-$(printf %02d "$2")-$3.png"
  npm run -s engine -- png --level "$2" --light "$3" --state max --view app --ui scrims --out "$f" >/dev/null 2>&1 \
    && echo "ok $f" || echo "FAIL $f"
}
for n in 1 3 6 10 12; do shot "$1" "$n" day; done
for n in 6 12; do shot "$1" "$n" night; done
