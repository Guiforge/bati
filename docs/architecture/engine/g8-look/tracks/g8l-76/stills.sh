#!/bin/sh
# usage: stills.sh <outdir> <spec>... : G8L-76's stills, each spec LEVEL:STATE:LIGHT (state max|player, light day|night),
# png --view app --ui app --crest bear:adult --t 7000 --scale 3, saved as <outdir>/<state>-NN-<light>.png.
# ENGINE_CACHE and TMPDIR as set; run the whole batch through scripts/iso/team/heavy.sh.
cd "$(dirname "$0")/../../../../../.." || exit 1
o="$1"; shift; mkdir -p "$o"
for s in "$@"; do
  n=${s%%:*}; r=${s#*:}; st=${r%%:*}; l=${r#*:}
  npm run -s engine -- png --view app --ui app --crest bear:adult --t 7000 --state "$st" --level "$n" --light "$l" \
    --scale 3 --out "$o/$st-$(printf %02d "$n")-$l.png" >/dev/null || echo "fail $s"
done
