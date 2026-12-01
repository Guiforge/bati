#!/bin/bash
# Renders every tier, day and night, at the opening view and two zooms, through the atelier.
# Usage: loop/render-round.sh N   ->  loop/renders/round-N/t{tier}-{light}-{open|z175|z267|app|at-NAME}.png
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
# the app's own view (map area and band), then zoom 1.75 on the places one judges
shot() { # tier light name query
  node scripts/atelier/atelier.js render --no-build --tier $1 --light $2 --query "$4" --out "$OUT/tmp" >/dev/null 2>&1
  mv "$(ls -t "$OUT"/tmp/*.png | head -1)" "$OUT/t$1-$2-$3.png"
}
for l in jour nuit; do
  for t in $(seq 1 12); do shot $t $l app "cadre=app"; done
  for spec in fire:12,11:"1 4 8 9 10 11 12" bridge:1,10:"8 9 10 11 12" quarry:7,-1:"4 8 12" \
    market:18,15:"4 5 8 12" north:5,3:"1 2 6 10 12" south:12,17:"7 8 9 10 11 12"; do
    IFS=: read -r n at tiers <<<"$spec"
    for t in $tiers; do shot $t $l "at-$n" "zoom=1.75&at=$at"; done
  done
done
rmdir "$OUT/tmp" 2>/dev/null || rm -rf "$OUT/tmp"
ls "$OUT" | wc -l
