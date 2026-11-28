#!/bin/sh
# G8L-83: pair83.sh LEFT RIGHT OUT [x0 y0 x1 y1]: pair83.py through uv.
exec uv run -q --no-project --with pillow python -I "$(dirname "$0")/pair83.py" "$@"
