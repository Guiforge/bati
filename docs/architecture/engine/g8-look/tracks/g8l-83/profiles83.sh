#!/bin/sh
# G8L-83: the radial profiles round the campfire at 2, 6 and 12 on the night ground rasters (profile83.py). From the root.
D=$(dirname "$0")
for spec in 2:22:299 6:24:300 12:18:297; do
  IFS=: read n x y <<E
$spec
E
  uv run -q --no-project --with pillow --with numpy python -I "$D/profile83.py" "$PWD" "$n" "$x" "$y"
done
