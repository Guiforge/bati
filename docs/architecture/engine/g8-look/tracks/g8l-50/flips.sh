#!/bin/sh
# usage: flips.sh <outdir> : flip sheets, level N beside level N+1 over the same world box and scale (scene-box.ts),
# for 1-2, 2-3, 3-4, 5-6, 9-10, day and night. Run from anywhere; ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
D=docs/architecture/engine/g8-look/tracks/g8l-50
cp "$D/scene-box.ts.txt" "$D/scene-box.ts"
T="${TMPDIR:-/tmp}/flips50"; mkdir -p "$T" "$1"
for p in 1 2 3 5 9; do q=$((p + 1)); for l in day night; do
  for n in $p $q; do
    npx tsx "$D/scene-box.ts" "$n" "$l" -700 -320 1300 900 1 "$T/s$n-$l.png" >/dev/null 2>&1 || echo "fail $n $l"
  done
  python3 -I -c "import sys; from PIL import Image, ImageDraw
a, b = Image.open(sys.argv[1]).convert('RGB'), Image.open(sys.argv[2]).convert('RGB')
s = Image.new('RGB', (a.width * 2 + 8, a.height), (0, 0, 0)); s.paste(a, (0, 0)); s.paste(b, (a.width + 8, 0))
d = ImageDraw.Draw(s); d.text((12, 10), sys.argv[4], fill=(255, 255, 255)); d.text((a.width + 20, 10), sys.argv[5], fill=(255, 255, 255))
s.save(sys.argv[3], quality=92, method=6)" "$T/s$p-$l.png" "$T/s$q-$l.png" "$1/flip-$(printf %02d $p)-$(printf %02d $q)-$l.webp" "level $p" "level $q"
done; done
rm -f "$D/scene-box.ts"
