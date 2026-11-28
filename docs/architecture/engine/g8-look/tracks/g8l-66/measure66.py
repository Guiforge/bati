"""G8L-66: G8L-62's continuity measure (same renders, g8l-50/render50.sh <dir>, same box and threshold) with this
task's intended changes added: 4 -> 5 the fields of FIELDS5, 5 -> 6 the countryside off both islands (the farmland
arrives whole, as 3 -> 4 counts it), 7 -> 8 the basin's brook on the island (world66.BROOK). The stream's repaint is
the same on every level, so it is in no pair's mask.

    uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I measure66.py <dir>
"""
import json, pathlib, sys

import numpy as np
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-50"), str(HERE.parent / "g8l-55"), str(HERE.parent / "g8l-62")]
import measure50 as M  # noqa: E402
import measure62  # noqa: E402  (sets M.intended to G8L-62's)
import world66 as W  # noqa: E402

BASE = M.intended
SHAPE = (W.BOX[3] * W.K, W.BOX[2] * W.K)


def countryside(n):
    return ~nd.binary_erosion(M.island(n) & M.island(n + 1), iterations=4)


MINE = {
    4: measure62.world_to_box(W.fields_mask(W.FIELDS5, SHAPE) > 0.02),
    5: countryside(5),
    7: measure62.world_to_box(W.line_mask(W.BROOK, 16, SHAPE)),
}


def intended(n):
    m = BASE(n)
    if n in MINE:
        m |= nd.binary_dilation(MINE[n], iterations=8)
    return m


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
