#!/bin/sh
# usage: render.sh before|after ; renders levels 1, 6, 12, day and night, max and player, saved as webp q92
# (the large-file hook stops pngs over 2 MB)
cd "$(dirname "$0")/../../../../../.." || exit 1
D=docs/architecture/engine/g8-look/tracks/g8l-15b
for n in 1 6 12; do for l in day night; do for s in max player; do
  f=$D/$1-$n-$l-$s
  npm run -s engine -- png --level $n --light $l --view app --ui scrims --state $s --out "$f.png" >/dev/null || echo "fail $n $l $s"
  python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1] + '.png').save(sys.argv[1] + '.webp', 'WEBP', quality=92)" "$f" && rm "$f.png"
done; done; done
