#!/usr/bin/env bash
# G8L-63 pass stills. From the worktree root:
#   docs/architecture/engine/g8-look/tracks/g8l-63/pass63.sh <pass-dir-name> <kit14-dir>
# Renders png --view app --ui app --state max --scale 3 --t 7000 for levels 1 2 3 6 10 11 12, day and night, then
# sheet63.py lays each beside its wave 14 kit still, the heart crops of 6 and 12 (day and night) at full 3x beside the
# kit's, and a phone row (360 px wide), into rounds/g8l-63/<pass>/.
set -euo pipefail
pass=$1 kit=$2
R=docs/architecture/engine/g8-look/rounds/g8l-63/$pass
export ENGINE_CACHE=${ENGINE_CACHE:-/tmp/g8l63/engine} TMPDIR=${TMPDIR:-/tmp/g8l63/tmp}
P=/tmp/g8l63/png/$pass
mkdir -p "$R" "$P"
for n in 01 02 03 06 10 11 12; do
  for l in day night; do
    npm run -s engine -- png --view app --ui app --state max --level "$((10#$n))" --light "$l" --scale 3 --t 7000 \
      --out "$P/level-$n-$l.png" >/dev/null
  done
done
uv run -q --no-project --with pillow python -I "$(dirname "$0")/sheet63.py" "$P" "$kit" "$R"
