#!/usr/bin/env bash
# G8L-40: the nine size stills size-level-{10,11,12}-{100,130,150}.png and their cover lines (size.jsonl). Repo root.
set -u
export ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp
D=docs/architecture/engine/g8-look/tracks/g8l-40
cp "$D/size.ts.txt" "$D/size.ts"
: > "$D/size.jsonl"
for n in 10 11 12; do
  for f in 100 130 150; do
    npx tsx "$D/size.ts" "$n" "$(echo "scale=2; $f/100" | bc)" day "$D/size-level-$n-$f.png" 2>/dev/null | grep '^{' >> "$D/size.jsonl"
  done
done
rm -f "$D/size.ts"
cat "$D/size.jsonl"
