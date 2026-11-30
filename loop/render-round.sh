#!/bin/bash
# Renders every tier, day and night, at the opening view and two zooms, through the atelier.
# Usage: loop/render-round.sh N   ->  loop/renders/round-N/t{tier}-{light}-{open|z175|z267}.png
set -e
N="$1"; OUT="loop/renders/round-$N"; mkdir -p "$OUT"
node scripts/atelier/atelier.js render --tier 1 --light jour --out "$OUT/tmp" >/dev/null 2>&1
for t in $(seq 1 12); do for l in jour nuit; do
  for v in open:"" z175:"zoom=1.75" z267:"zoom=2.667"; do
    name=${v%%:*}; q=${v#*:}
    node scripts/atelier/atelier.js render --no-build --tier $t --light $l ${q:+--query "$q"} --out "$OUT/tmp" >/dev/null 2>&1
    mv "$(ls -t "$OUT"/tmp/*.png | head -1)" "$OUT/t$t-$l-$name.png"
  done
done; done
rmdir "$OUT/tmp" 2>/dev/null || rm -rf "$OUT/tmp"
ls "$OUT" | wc -l
