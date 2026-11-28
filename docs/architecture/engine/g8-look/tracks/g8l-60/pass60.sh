#!/usr/bin/env bash
# G8L-60 pass stills. From the worktree root:
#   docs/architecture/engine/g8-look/tracks/g8l-60/pass60.sh <pass-dir-name> <kit13-dir> <targets-dir>
# Renders png --view app --ui app --state max --scale 3 --t 7000 for the night levels 1 3 6 9 11 12 and the day 7 12,
# then sheet60.py lays each beside its wave 13 kit still (and the G8L-56 night target where one exists), plus the
# heart crops of 6 and 12 by night at full 3x, into rounds/g8l-60/<pass>/.
set -euo pipefail
pass=$1 kit=$2 targets=$3
R=docs/architecture/engine/g8-look/rounds/g8l-60/$pass
export ENGINE_CACHE=${ENGINE_CACHE:-/tmp/g8l60/engine} TMPDIR=${TMPDIR:-/tmp/g8l60/tmp}
P=/tmp/g8l60/png/$pass
mkdir -p "$R" "$P"
for x in 01:night 03:night 06:night 09:night 11:night 12:night 07:day 12:day; do
  n=${x%:*} l=${x#*:}
  npm run -s engine -- png --view app --ui app --state max --level "$((10#$n))" --light "$l" --scale 3 --t 7000 \
    --out "$P/level-$n-$l.png" >/dev/null
done
uv run -q --no-project --with pillow python -I "$(dirname "$0")/sheet60.py" "$P" "$kit" "$targets" "$R"
