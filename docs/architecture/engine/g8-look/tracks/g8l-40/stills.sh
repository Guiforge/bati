#!/usr/bin/env bash
# G8L-40 stills: png --view app --ui scrims, state max. usage: stills.sh <before|after> [level:light ...]
# Run from the repo root. before-* were drawn on 7b399d672 (g8l/36-corrections), after-* on this branch.
set -u
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
mkdir -p "$TMPDIR"
out=docs/architecture/engine/g8-look/tracks/g8l-40
tag=$1; shift
set -- ${@:-1:day 6:day 10:day 11:day 12:day 6:night 12:night}
for s in "$@"; do
  n=${s%%:*}; l=${s##*:}
  f="$out/$tag-level-$(printf %02d "$n")-$l.png"
  npm run -s engine -- png --level "$n" --light "$l" --state max --view app --ui scrims --out "$f" >/dev/null 2>"$TMPDIR/still.err" \
    && echo "ok $f" || { echo "FAIL $f"; tail -5 "$TMPDIR/still.err"; }
done
