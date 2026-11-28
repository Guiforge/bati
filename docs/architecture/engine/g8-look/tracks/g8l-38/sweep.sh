#!/bin/sh
# G8L-38's sweep, by day, state max, app view with the scrims: A the rule, B 8 % further out, C 8 % closer (level 1: A, C). Run from the repo root.
set -e
D=docs/architecture/engine/g8-look/tracks/g8l-38
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
for s in 1:A:1 1:C:1.08 6:A:1 6:B:0.92 6:C:1.08 10:A:1 10:B:0.92 10:C:1.08 12:A:1 12:B:0.92 12:C:1.08; do
  n=${s%%:*}; r=${s#*:}; k=${r#*:}; r=${r%%:*}
  N=$(printf %02d $n)
  npm run -s engine -- png --level $n --light day --view app --ui scrims --open-zoom $k --out "$D/sweep-level-$N-$r.png" >/dev/null
done
echo done sweep
