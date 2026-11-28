#!/bin/sh
# usage: stills.sh <outdir> : G8L-54's app stills (png --view app --ui scrims --state max --scale 3 --t 7000; --state max
# now claims every base up to the level, so the castle wall, armory and the other rule-B stages show their true top) at
# levels 1, 3, 6, 9, 12, day and night, saved as WebP q90, and the castle wall's rank ladder. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
mkdir -p "$1"
for n in 1 3 6 9 12; do for l in day night; do
  f="$1/level-$(printf %02d "$n")-$l-max.png"
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --state max --scale 3 --t 7000 --out "$f" >/dev/null || echo "fail $n $l"
  python3 -I -c "import sys, os; from PIL import Image; p = sys.argv[1]; Image.open(p).convert('RGB').save(p[:-4] + '.webp', 'WEBP', quality=90, method=6); os.remove(p)" "$f"
done; done
python3 -I docs/architecture/engine/g8-look/tracks/g8l-54/ladder.py "$1/wall-ladder.webp"
