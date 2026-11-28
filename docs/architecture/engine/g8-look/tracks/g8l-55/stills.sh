#!/bin/sh
# usage: stills.sh <outdir> <level>... : the app stills of G8L-55 (png --view app --ui app --state max --scale 3 --t 7000),
# day and night, saved as JPEG q88. Run from anywhere; ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; shift; mkdir -p "$o"
for n in "$@"; do for l in day night; do
  f="$o/level-$(printf %02d "$n")-$l.png"
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui app --state max --scale 3 --t 7000 --out "$f" >/dev/null || echo "fail $n $l"
  python3 -I -c "import sys, os; from PIL import Image; p = sys.argv[1]; Image.open(p).convert('RGB').save(p[:-4] + '.jpg', quality=88); os.remove(p)" "$f"
done; done
