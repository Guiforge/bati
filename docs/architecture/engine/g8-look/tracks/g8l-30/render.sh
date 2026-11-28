#!/bin/sh
# usage: render.sh <set> : the app view (png --view app --ui scrims) of levels 1 to 12 by day and by night, at scale 1
# (webp q90 here for before/after, levels 1, 6, 12 by night) and scale 3, and the whole island box at 2 px per dp
# (box.ts) into the art-loop cache for close-ups.
cd "$(dirname "$0")/../../../../../.." || exit 1
export ENGINE_CACHE="$PWD/.cache/engine"
D=docs/architecture/engine/g8-look/tracks/g8l-30
C="$HOME/.cache/bati-art-loop/iso/g8l-30/$1"
mkdir -p "$C"
cp "$D/box.ts.txt" "$D/box.ts"
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do for l in day night; do
  N=$(printf %02d "$n")
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --scale 3 --out "$C/app-$N-$l.png" >/dev/null || echo "fail $n $l"
  npx tsx "$D/box.ts" "$n" "$l" -660 -330 1200 870 2 "$C/island-$n-$l.png" >/dev/null 2>&1 || echo "fail box $n $l"
  case "$l$n" in day*|night1|night6|night12)
    npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --out "$C/s1.png" >/dev/null &&
    python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], 'WEBP', quality=90)" "$C/s1.png" "$D/$1-$N-$l.webp" ;;
  esac
done; done
rm -f "$D/box.ts" "$C/s1.png"
echo rendered "$1"
