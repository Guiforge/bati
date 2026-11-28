#!/bin/sh
# usage: stills79.sh <outdir> [spec...]: G8L-79's stills as PNG under <outdir>. Default set: night 1 2 4 6 9 12, day 6 to 9,
# walking night views at 12 on windmill, druid_grove and campfire. A spec is LEVEL:LIGHT or LEVEL:LIGHT:FOCUS.
# png --view app --ui app --crest bear:adult --t 7000 --state player --scale 3 (walking: 3.45 --zoom 1.15 --focus).
cd "$(dirname "$0")/../../../../../.." || exit 1
export ENGINE_CACHE=${ENGINE_CACHE:-/tmp/g8l79/engine} TMPDIR=${TMPDIR:-/tmp/g8l79/tmp}
o="$1"; shift; mkdir -p "$o"
[ $# -eq 0 ] && set -- 1:night 2:night 4:night 6:night 9:night 12:night 6:day 7:day 8:day 9:day \
  12:night:windmill 12:night:druid_grove 12:night:campfire
rm -rf "$ENGINE_CACHE/engine-png"
for s in "$@"; do
  n=${s%%:*}; r=${s#*:}; l=${r%%:*}; f=; [ "$r" != "$l" ] && f=${r#*:}
  nn=$(printf %02d "$n")
  if [ -n "$f" ]; then
    npm run -s engine -- png --view app --ui app --crest bear:adult --t 7000 --state player --level "$n" --light "$l" \
      --scale 3.45 --zoom 1.15 --focus "$f" --out "$o/walk-$nn-$l-$f.png" >/dev/null || echo "fail $s"
  else
    npm run -s engine -- png --view app --ui app --crest bear:adult --t 7000 --state player --level "$n" --light "$l" \
      --scale 3 --out "$o/level-$nn-$l.png" >/dev/null || echo "fail $s"
  fi
done
