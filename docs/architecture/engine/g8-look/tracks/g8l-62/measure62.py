"""G8L-62: G8L-50's continuity measure (same renders, g8l-50/render50.sh <dir>, same box and threshold) with G8L-55's
intended masks plus this task's: 2 -> 3 the third fallow plot, 9 -> 10 every inner street and the paved road out of
the bridge, 10 -> 11 the three hamlets, 11 -> 12 the avenue (dilated 8 px as G8L-55 did).

    uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I measure62.py <dir>
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-50"), str(HERE.parent / "g8l-55"), str(HERE)]
import measure50 as M  # noqa: E402
import measure55  # noqa: E402,F401  (sets M.intended to G8L-55's)
import pave62 as P62  # noqa: E402
import world62 as W  # noqa: E402

BASE = M.intended
PAVE = P62.masks()


def world_to_box(m):
    """A world mask (BOX of world50 at K px per dp) over the measure's box (1 px per dp)."""
    small = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).resize((W.BOX[2], W.BOX[3]), Image.BOX)) > 0
    bx, by, bw, bh = M.BOX
    x0, y0 = bx - W.BOX[0], by - W.BOX[1]
    return small[y0 : y0 + bh, x0 : x0 + bw]


SHAPE = (W.BOX[3] * W.K, W.BOX[2] * W.K)
MINE = {
    2: world_to_box(W.spot_mask("plot3", SHAPE)),
    9: M.to_world(PAVE[10]) | world_to_box(W.spot_mask("road", SHAPE)),
    10: np.logical_or.reduce([world_to_box(W.spot_mask(h, SHAPE)) for h in W.HAMLETS]),
    11: M.to_world(PAVE[12]),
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
