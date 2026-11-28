#!/usr/bin/env bash
# G8L-69 pass stills. From the worktree root:
#   docs/architecture/engine/g8-look/tracks/g8l-69/pass69.sh <pass-dir-name> <kit15-dir>
# Renders png --view app --ui app --state max --scale 3 --t 7000 for levels 1 3 6 11 12 by night and 1 4 6 12 by day,
# then sheet69.py lays each beside its wave 15 kit still, the heart crops of 6 and 12 (day and night) at full 3x beside
# the kit's, and a phone row (360 px wide), into rounds/g8l-69/<pass>/.
set -euo pipefail
pass=$1 kit=$2
R=docs/architecture/engine/g8-look/rounds/g8l-69/$pass
export ENGINE_CACHE=${ENGINE_CACHE:-/tmp/g8l69/engine} TMPDIR=${TMPDIR:-/tmp/g8l69/tmp}
P=/tmp/g8l69/png/$pass
mkdir -p "$R" "$P"
rm -rf "$ENGINE_CACHE/engine-png"
for nl in 01:night 03:night 06:night 11:night 12:night 01:day 04:day 06:day 12:day; do
  n=${nl%:*} l=${nl#*:}
  npm run -s engine -- png --view app --ui app --state max --level "$((10#$n))" --light "$l" --scale 3 --t 7000 \
    --out "$P/level-$n-$l.png" >/dev/null
done
uv run -q --no-project --with pillow python -I "$(dirname "$0")/sheet69.py" "$P" "$kit" "$R"
