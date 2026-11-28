#!/bin/sh
# usage: quarter.sh <outdir> <tag> [levels]: the north-west quarter crop (png --view app --ui app --scale 3 --t 7000,
# state max) at the given levels by day, as JPEG <tag>-level-NN-day.jpg. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
out=$1; tag=$2; mkdir -p "$out"
for n in ${3:-9 10 12}; do
  f="$out/$tag-level-$(printf %02d "$n")-day"
  npm run -s engine -- png --level "$n" --light day --view app --ui app --state max --scale 3 --t 7000 --out "$f.png" >/dev/null || echo "fail $n"
  python3 -I -c "import sys; from PIL import Image; im=Image.open(sys.argv[1]+'.png').convert('RGB'); im.crop((0,380,1000,1650)).save(sys.argv[1]+'.jpg',quality=86)" "$f" && rm "$f.png"
done
