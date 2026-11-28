#!/bin/sh
# usage: alone.sh <outdir> [light] [buildings...]: each building's rough, solid and grand rendered alone
# (png --building --stage --scale 3). ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
out=$1; light=${2:-day}; shift; shift 2>/dev/null
mkdir -p "$out"
set -- ${@:-campfire heroes_hall tent training_dummy well archery_range forge fountain armory farm quarry windmill wizard_tower}
for b in "$@"; do for s in rough solid grand; do
  npm run -s engine -- png --building "$b" --stage "$s" --light "$light" --scale 3 --out "$out/$b-$s-$light.png" >/dev/null || echo "fail $b $s"
done; done
