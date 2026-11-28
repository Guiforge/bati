#!/bin/sh
# usage: stills.sh <outdir> : the app stills of G8L-50 (png --view app --ui scrims --state max --scale 3) at levels 1, 2,
# 3, 4, 6, 9, 10, 12, day and night. Run from anywhere; ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
mkdir -p "$1"
for n in 1 2 3 4 6 9 10 12; do for l in day night; do
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --state max --scale 3 \
    --out "$1/level-$(printf %02d "$n")-$l-max.png" >/dev/null || echo "fail $n $l"
  python3 -I -c "import sys, os; from PIL import Image; p = sys.argv[1]; Image.open(p).convert('RGB').save(p[:-4] + '.webp', 'WEBP', quality=90, method=6); os.remove(p)" "$1/level-$(printf %02d "$n")-$l-max.png"
done; done
