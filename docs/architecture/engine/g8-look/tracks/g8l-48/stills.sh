#!/usr/bin/env bash
# G8L-48 stills: png --view app --ui scrims, state max (and player at 12 by day). usage: stills.sh [level:light[:state] ...]
# Run from the repo root. before-* are rounds/wave10a's (d7ec0c9b3, the same command), after-* this branch.
set -u
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
mkdir -p "$TMPDIR"
out=docs/architecture/engine/g8-look/tracks/g8l-48
set -- ${@:-9:day 9:night 10:day 10:night 11:day 11:night 12:day 12:night 12:day:player}
for s in "$@"; do
  IFS=: read -r n l st <<<"$s"
  st=${st:-max}
  f="$out/after-level-$(printf %02d "$n")-$l$([ "$st" = player ] && echo -player).png"
  npm run -s engine -- png --level "$n" --light "$l" --state "$st" --view app --ui scrims --out "$f" >/dev/null 2>"$TMPDIR/still.err" \
    && echo "ok $f" || { echo "FAIL $f"; tail -5 "$TMPDIR/still.err"; }
done
