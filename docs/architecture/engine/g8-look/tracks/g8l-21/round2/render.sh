#!/bin/sh
# G8L-21b: the app's opening frame, after: levels 9 to 12 day and night, levels 1, 2, 6, 7 by day, as WebP in round2/,
# then the growth strips 9 to 12 (before from ../before, after from here). Run from the repository root.
set -e
D=docs/architecture/engine/g8-look/tracks/g8l-21/round2
B=docs/architecture/engine/g8-look/tracks/g8l-21/before
shot() {
  npm run -s engine -- png --level "$1" --light "$2" --view app --ui scrims --out "$D/after-$(printf %02d "$1")-$2.png" >/dev/null
  magick "$D/after-$(printf %02d "$1")-$2.png" -quality 85 "$D/after-$(printf %02d "$1")-$2.webp"
  rm "$D/after-$(printf %02d "$1")-$2.png"
}
for n in 9 10 11 12; do shot "$n" day; shot "$n" night; done
for n in 1 2 6 7; do shot "$n" day; done
for l in day night; do
  magick "$D/after-09-$l.webp" "$D/after-10-$l.webp" "$D/after-11-$l.webp" "$D/after-12-$l.webp" -crop 588x900+0+40 +repage +append -resize 60% -quality 85 "$D/growth-09-12-$l-after.webp"
done
