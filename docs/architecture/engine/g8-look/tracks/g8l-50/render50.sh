#!/bin/sh
# usage: render50.sh <outdir> : the land alone (land-box.ts, FOREST=0) of levels 1 to 12, day and night, over one box
# (-820 -460 1560 1160 dp at 1 px per dp), what measure50.py reads. Run from anywhere. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
D=docs/architecture/engine/g8-look/tracks/g8l-50
mkdir -p "$1"
cp "$D/land-box.ts.txt" "$D/land-box.ts"
for n in $(seq 1 12); do for l in day night; do
  FOREST=0 npx tsx "$D/land-box.ts" "$n" "$l" -820 -460 1560 1160 1 "$1/l$(printf %02d "$n")-$l.png" >/dev/null 2>&1 || echo "fail $n $l"
done; done
rm -f "$D/land-box.ts"
