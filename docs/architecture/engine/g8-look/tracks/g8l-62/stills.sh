#!/bin/sh
# usage: stills.sh <outdir> : G8L-62's stills (png --view app --ui app --scale 3 --t 7000, JPEG q85): levels 1 2 3 4 9 10
# 11 12 day and night in state max, 9 10 11 12 day in state player; then the phone-size strips of 9 to 12 (360 px a
# level): strip-max-day, strip-player-day, strip-max-night. Run from anywhere; ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; mkdir -p "$o"
shot() {
  f="$o/$3-$(printf %02d "$1")-$2.png"
  npm run -s engine -- png --level "$1" --light "$2" --view app --ui app --state "$3" --scale 3 --t 7000 --out "$f" >/dev/null || echo "fail $*"
  python3 -I -c "import sys, os; from PIL import Image; p = sys.argv[1]; Image.open(p).convert('RGB').save(p[:-4] + '.jpg', quality=85); os.remove(p)" "$f"
}
for n in 1 2 3 4 9 10 11 12; do shot "$n" day max; shot "$n" night max; done
for n in 9 10 11 12; do shot "$n" day player; done
for s in max-day player-day max-night; do
  python3 -I -c "import sys; from PIL import Image
o, s = sys.argv[1], sys.argv[2]; st, li = s.split('-')
ims = [Image.open(f'{o}/{st}-{n:02d}-{li}.jpg') for n in (9, 10, 11, 12)]
ims = [i.crop((0, 0, i.width, int(i.height * 0.66))).resize((360, int(360 * i.height * 0.66 / i.width))) for i in ims]
out = Image.new('RGB', (360 * 4 + 24, ims[0].height), (0, 0, 0))
for k, i in enumerate(ims): out.paste(i, (k * 368, 0))
out.save(f'{o}/strip-{s}.jpg', quality=88)" "$o" "$s"
done
