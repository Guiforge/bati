#!/bin/sh
# G8L-88: bake88.sh TAG [full]: npm run content through heavy.sh, log and sha256 of every generated file (bake83.sh)
B=$HOME/.cache/bati-engine/g8l-88
export ENGINE_CACHE=$B/engine TMPDIR=$B/tmp
[ "$2" = full ] && export BATI_BAKE_FULL=1
s=$(date +%s)
scripts/iso/team/heavy.sh npm run -s content > "$B/$1.log" 2>&1; rc=$?
echo "rc $rc wall $(( $(date +%s) - s )) s" >> "$B/$1.log"
find content/village/generated assets/images/village/iso scripts/provenance.json -type f -print0 | sort -z | xargs -0 sha256sum > "$B/$1.sha"
