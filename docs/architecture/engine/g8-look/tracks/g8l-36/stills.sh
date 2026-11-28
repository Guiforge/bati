#!/usr/bin/env bash
# G8L-36 stills: after-* from this branch (png --view app --ui scrims, state max); before-* are wave8a's, drawn by
# the same command on 260685d30 (rounds/wave8a/), copied. Run from the repo root.
set -u
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
out=docs/architecture/engine/g8-look/tracks/g8l-36
shot() { # level light
  local f="$out/after-level-$(printf %02d "$1")-$2.png"
  npm run -s engine -- png --level "$1" --light "$2" --state max --view app --ui scrims --out "$f" >/dev/null 2>&1 \
    && echo "ok $f" || echo "FAIL $f"
  cp "docs/architecture/engine/g8-look/rounds/wave8a/level-$(printf %02d "$1")-$2-max.png" \
    "$out/before-level-$(printf %02d "$1")-$2.png"
}
for n in 1 6 10 11 12; do shot "$n" day; done
shot 12 night
