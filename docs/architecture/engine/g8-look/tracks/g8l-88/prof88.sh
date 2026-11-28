#!/bin/sh
# prof88.sh TAG LEVEL X Y W H FX FY: preview then radial profile round FX FY (tune with TUNE83 / G83N)
./pv88.sh "$1" "$2" "$3" "$4" "$5" "$6" 0.5 >/dev/null
uv run -q --no-project --with pillow --with numpy python -I prof8dir.py $HOME/.cache/bati-engine/g8l-88/png/$1.rgba "$3" "$4" "$5" "$7" "$8"
