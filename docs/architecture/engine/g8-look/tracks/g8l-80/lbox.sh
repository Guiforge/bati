#!/bin/sh
# usage: lbox.sh <level> <day|night> <x> <y> <w> <h> <scale> <out.png> : G8L-50's land-box.ts (the land alone, world
# tiles and baked island, no building) over one map box. ENGINE_CACHE and TMPDIR as set.
cd "$(dirname "$0")/../../../../../.." || exit 1
D=docs/architecture/engine/g8-look/tracks/g8l-80
f="$D/land-box-$$.ts"
cp docs/architecture/engine/g8-look/tracks/g8l-50/land-box.ts.txt "$f"
npx tsx "$f" "$@" >/dev/null 2>&1 || echo "fail $*"
rm -f "$f"
