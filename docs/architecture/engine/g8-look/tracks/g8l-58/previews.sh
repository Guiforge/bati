#!/bin/sh
# usage: previews.sh <outdir> <c>: levels 1 to 4 by day with every G8L-58 building's candidate <c> swapped in for its
# rough and solid lit copies (preview.py puts the shipped files back). ENGINE_CACHE and TMPDIR as set.
H="$(dirname "$0")"; W="$HOME/.cache/bati-art-loop/iso/g8l-58"; mkdir -p "$1"
sw=""
for b in heroes_hall forge armory archery_range tent training_dummy; do for s in rough solid; do
  sw="$sw $b/$s.jour.webp=$W/${b}_c$2_$s.webp"; done; done
for n in 1 2 3 4; do python3 -I "$H/preview.py" "$1/c$2-level-0$n-day.png" "$n" day $sw; done
