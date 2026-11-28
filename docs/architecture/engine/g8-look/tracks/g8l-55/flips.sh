#!/bin/sh
# usage: flips.sh <outdir> : flip sheets of G8L-55, level N beside N+1 over the same world box (-700 -560 1300 1200 dp,
# scale 1, the whole scene at t 0 by g8l-50/scene-box.ts), for 6-7, 7-8, 9-10, 10-11, 11-12, day and night, WebP q90.
# Run from anywhere; ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
D=docs/architecture/engine/g8-look/tracks/g8l-50
cp "$D/scene-box.ts.txt" "$D/scene-box.ts"
T="${TMPDIR:-/tmp}/flips55"; mkdir -p "$T" "$1"
for p in 6 7 9 10 11; do q=$((p + 1)); for l in day night; do
  for n in $p $q; do
    [ -f "$T/s$n-$l.png" ] || npx tsx "$D/scene-box.ts" "$n" "$l" -700 -560 1300 1200 1 "$T/s$n-$l.png" >/dev/null 2>&1 || echo "fail $n $l"
  done
  python3 -I -c "import sys; from PIL import Image, ImageDraw
a, b = Image.open(sys.argv[1]).convert('RGB'), Image.open(sys.argv[2]).convert('RGB')
s = Image.new('RGB', (a.width * 2 + 8, a.height), (0, 0, 0)); s.paste(a, (0, 0)); s.paste(b, (a.width + 8, 0))
d = ImageDraw.Draw(s); d.text((12, 10), sys.argv[4], fill=(255, 255, 255)); d.text((a.width + 20, 10), sys.argv[5], fill=(255, 255, 255))
s.save(sys.argv[3], quality=90, method=6)" "$T/s$p-$l.png" "$T/s$q-$l.png" "$1/flip-$(printf %02d $p)-$(printf %02d $q)-$l.webp" "level $p" "level $q"
done; done
rm -f "$D/scene-box.ts"; rm -rf "$T"
