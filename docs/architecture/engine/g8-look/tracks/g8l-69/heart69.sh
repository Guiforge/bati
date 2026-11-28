#!/usr/bin/env bash
# heart69.sh level light tag: quick-bake the ground of one level-light, render app still, crop heart
set -e
D=$(cd "$(dirname "$0")" && pwd)
cd "$(git rev-parse --show-toplevel)"
export ENGINE_CACHE=/tmp/g8l69/engine TMPDIR=/tmp/g8l69/tmp
n=$1 l=$2 tag=$3; shift 3
npx tsx quick69.ts $n:$l "$@" 2>&1 | grep -v notice
rm -rf /tmp/g8l69/engine/engine-png
nn=$(printf %02d $n)
npm run -s engine -- png --view app --ui app --state max --level $n --light $l --scale 3 --t 7000 --out /tmp/g8l69/png/$tag-$nn-$l.png >/dev/null
uv run -q --no-project --with pillow python -I "$D/crop69.py" /tmp/g8l69/png/$tag-$nn-$l.png /tmp/g8l69/$tag-$nn-$l-heart.jpg 0.19 0.29 0.81 0.63
