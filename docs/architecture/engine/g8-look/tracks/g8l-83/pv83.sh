#!/bin/sh
# G8L-83: pv83.sh TAG LEVEL X Y W H [SCALE]: a preview83 still to $HOME/.cache/bati-engine/g8l83/png/TAG.jpg. From the root.
export ENGINE_CACHE=$HOME/.cache/bati-engine/g8l83/engine TMPDIR=$HOME/.cache/bati-engine/g8l83/tmp
P=$HOME/.cache/bati-engine/g8l83/png
npx tsx preview83.ts "$2" "$3" "$4" "$5" "$6" "$P/$1.rgba" 2>&1 | grep -v notice
uv run -q --no-project --with pillow python -I "$(dirname "$0")/prev83.py" "$P/$1.rgba" "$P/$1.jpg" "${7:-0.5}"
