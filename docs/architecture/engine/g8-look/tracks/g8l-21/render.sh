#!/bin/sh
# G8L-21: the app's opening frame at levels 9 to 12, day and night, into <dir>, then the growth strips 9 to 12.
# Run from the repository root: sh docs/architecture/engine/g8-look/tracks/g8l-21/render.sh <dir>
set -e
D=${1:?dir}
mkdir -p "$D"
for n in 9 10 11 12; do
  for l in day night; do
    npm run -s engine -- png --level "$n" --light "$l" --view app --ui scrims --out "$D/L$(printf %02d "$n")-$l.png" >/dev/null
  done
done
for l in day night; do
  magick "$D/L09-$l.png" "$D/L10-$l.png" "$D/L11-$l.png" "$D/L12-$l.png" -crop 588x900+0+40 +repage +append -resize 60% "$D/growth-09-12-$l.png"
done
