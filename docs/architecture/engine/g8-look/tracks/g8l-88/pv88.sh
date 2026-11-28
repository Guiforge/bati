#!/bin/sh
# G8L-83: pv83.sh TAG LEVEL X Y W H [SCALE]: a preview88 still to $HOME/.cache/bati-engine/g8l-88/png/TAG.jpg. From the root.
export ENGINE_CACHE=$HOME/.cache/bati-engine/g8l-88/engine TMPDIR=$HOME/.cache/bati-engine/g8l-88/tmp
P=$HOME/.cache/bati-engine/g8l-88/png
npx tsx preview88.ts "$2" "$3" "$4" "$5" "$6" "$P/$1.rgba" 2>&1 | grep -v notice
uv run -q --no-project --with pillow python -I /home/guiforge/Documents/code/bati-harness/g8l-71/docs/architecture/engine/g8-look/tracks/g8l-83/prev83.py "$P/$1.rgba" "$P/$1.jpg" "${7:-0.5}"
