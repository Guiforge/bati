#!/bin/bash
# Renders levels 1-12 by day and 1, 6, 12 by night into this folder, prefix $1 (before / after).
cd "$(dirname "$0")/../../../../../.." || exit 1
out=docs/architecture/engine/g8-look/tracks/g8l-10
for n in 01 02 03 04 05 06 07 08 09 10 11 12; do
  npm run -s engine -- png --level $((10#$n)) --light day --view app --ui scrims --out "$out/$1-l$n-day.png" || echo "FAIL $n day"
done
for n in 01 06 12; do
  npm run -s engine -- png --level $((10#$n)) --light night --view app --ui scrims --out "$out/$1-l$n-night.png" || echo "FAIL $n night"
done
