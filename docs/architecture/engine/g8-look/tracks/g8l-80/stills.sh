#!/bin/sh
# usage: stills.sh <outdir> <spec>... : G8L-80's stills, each spec LEVEL:LIGHT[:FOCUS] (FOCUS: a walking view at
# --scale 3.45 --zoom 1.15 on that building), png --view app --ui app --crest bear:adult --state hero --t 7000, the
# opening view at --scale 3; saved as <outdir>/hero-NN-<light>[-<focus>].png. ENGINE_CACHE and TMPDIR as set; run the
# batch through scripts/iso/team/heavy.sh.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; shift; mkdir -p "$o"
for s in "$@"; do
  n=${s%%:*}; r=${s#*:}; l=${r%%:*}; f=""; [ "$r" != "$l" ] && f=${r#*:}
  name="$o/hero-$(printf %02d "$n")-$l${f:+-$f}.png"
  if [ -n "$f" ]; then
    npm run -s engine -- png --view app --ui app --crest bear:adult --t 7000 --state hero --level "$n" --light "$l" \
      --scale 3.45 --zoom 1.15 --focus "$f" --out "$name" >/dev/null || echo "fail $s"
  else
    npm run -s engine -- png --view app --ui app --crest bear:adult --t 7000 --state hero --level "$n" --light "$l" \
      --scale 3 --out "$name" >/dev/null || echo "fail $s"
  fi
done
