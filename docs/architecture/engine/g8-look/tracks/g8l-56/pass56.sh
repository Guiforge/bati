#!/usr/bin/env bash
# G8L-56 pass stills and sheets. From the worktree root:
#   docs/architecture/engine/g8-look/tracks/g8l-56/pass56.sh <pass-dir-name> [levels...]
# Writes rounds/g8l-56/<pass>/level-NN-<light>.jpg (png --view app --ui scrims --state max --scale 3 --t 7000, q82) and
# rounds/g8l-56/sheets/<pass>-NN-<light>.jpg: before | target (when one exists) | now, the scene alone (no UI) cropped
# to what the app shows above its title block, as the targets were (targets56.py).
set -euo pipefail
pass=$1; shift
levels=${*:-1 3 6 9 12}
R=docs/architecture/engine/g8-look/rounds/g8l-56
W=${G56_WORK:-/tmp/g8l56}
export ENGINE_CACHE=${ENGINE_CACHE:-$PWD/.cache/engine} TMPDIR=${TMPDIR:-$PWD/.cache/tmp}
mkdir -p "$R/$pass" "$R/sheets" "$W/$pass"
for n in $levels; do
  for light in day night; do
    f=$(printf 'level-%02d-%s' "$n" "$light")
    npm run -s engine -- png --view app --ui scrims --state max --level "$n" --light "$light" --scale 3 --t 7000 \
      --out "$TMPDIR/$f.png" >/dev/null
    magick "$TMPDIR/$f.png" -quality 82 "$R/$pass/$f.jpg" && rm "$TMPDIR/$f.png"
    s=$(printf '%02d-%s' "$n" "$light")
    npm run -s engine -- png --view app --state max --level "$n" --light "$light" --scale 3 --t 7000 \
      --out "$W/$pass/src-$s.png" >/dev/null
    uv run -q --no-project --with pillow python -I "$(dirname "$0")/sheet56.py" "$W/src-$s.png" "$R/targets" "$W/$pass/src-$s.png" \
      "$R/sheets/$pass-$s.jpg"
  done
done
