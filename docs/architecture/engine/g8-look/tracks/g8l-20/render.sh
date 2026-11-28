#!/bin/sh
# usage: render.sh before|after : the app view (png --view app --ui scrims) at levels 3, 6, 9, 12, day and night,
# --state player and max, as webp q90 here.
cd "$(dirname "$0")/../../../../../.." || exit 1
export ENGINE_CACHE="$PWD/.cache"
D=docs/architecture/engine/g8-look/tracks/g8l-20
for n in ${LEVELS:-3 6 9 12}; do for l in day night; do for s in player max; do
  f=$D/$1-$(printf %02d "$n")-$l-$s
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --state "$s" --out "$f.png" >/dev/null || echo "fail $n $l $s"
  python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1] + '.png').save(sys.argv[1] + '.webp', 'WEBP', quality=90)" "$f" && rm "$f.png"
done; done; done
echo rendered "$1"
