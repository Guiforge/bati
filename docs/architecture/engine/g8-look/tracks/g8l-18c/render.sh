#!/bin/sh
# usage: render.sh before|after : the app view (png --view app --ui scrims) of levels 1 to 12 by day and 3 to 12 by
# night as webp q90 here, and the whole island box at 2 px per dp (box.ts) into the art-loop cache for plots.py.
cd "$(dirname "$0")/../../../../../.." || exit 1
export ENGINE_CACHE="$PWD/.cache"
D=docs/architecture/engine/g8-look/tracks/g8l-18c
C="$HOME/.cache/bati-art-loop/iso/g8l-18c/$1"
mkdir -p "$C"
cp "$D/box.ts.txt" "$D/box.ts" 2>/dev/null
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do for l in day night; do
  [ "$l" = night ] && [ "$n" -lt 3 ] && continue
  f=$D/$1-$(printf %02d "$n")-$l
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --out "$f.png" >/dev/null || echo "fail $n $l"
  python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1] + '.png').save(sys.argv[1] + '.webp', 'WEBP', quality=90)" "$f" && rm "$f.png"
  [ "$n" -ge 3 ] && npx tsx "$D/box.ts" "$n" "$l" -660 -330 1200 870 2 "$C/island-$n-$l.png" >/dev/null 2>&1 || true
done; done
echo rendered "$1"
