#!/bin/sh
# usage: stills.sh <outdir> [kitdir]: G8L-58's stills, levels 1 to 4 by day and night (png --view app --ui app
# --state max --scale 3 --t 7000) as JPEG q85; with a kit folder (the wave 12 judge kit), each beside its kit
# counterpart (kit left, G8L-58 right), and a phone-size copy 360 px wide. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
mkdir -p "$1"
for n in 1 2 3 4; do for l in day night; do
  f="$1/level-0$n-$l"
  npm run -s engine -- png --level "$n" --light "$l" --view app --ui app --state max --scale 3 --t 7000 --out "$f.png" >/dev/null || echo "fail $n $l"
  python3 -I -c "
import sys, os
from PIL import Image
f, kit = sys.argv[1], sys.argv[2]
im = Image.open(f + '.png').convert('RGB'); os.remove(f + '.png')
im.save(f + '.jpg', quality=85)
im.resize((360, round(im.height * 360 / im.width)), Image.LANCZOS).save(f + '-phone.jpg', quality=88)
k = os.path.join(kit, os.path.basename(f) + '.jpg')
if kit and os.path.exists(k):
    a = Image.open(k).convert('RGB'); a = a.resize((im.width, round(a.height * im.width / a.width)), Image.LANCZOS)
    h = min(a.height, im.height); o = Image.new('RGB', (im.width * 2 + 16, h), (16, 16, 18))
    o.paste(a.crop((0, 0, im.width, h)), (0, 0)); o.paste(im.crop((0, 0, im.width, h)), (im.width + 16, 0))
    o = o.resize((o.width * 2 // 3, o.height * 2 // 3), Image.LANCZOS); o.save(f + '-vs-kit12.jpg', quality=82)
" "$f" "${2:-}"
done; done
