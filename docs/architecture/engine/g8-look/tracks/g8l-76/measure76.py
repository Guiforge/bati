"""G8L-76: G8L-66's continuity measure (g8l-50/render50.sh renders, same box and threshold) with this task's intended
changes added per pair, and the share of change inside them reported apart:

    2 -> 3   the pegged-out fields (FIELDS4 at GHOST, world)
    3 -> 4   the lawn (level 4's grass)
    4 -> 5   the gravel streets (band 5), the farm estate and the cart track (world)
    6 -> 7   the heart's cobbles and round square
    7 -> 8   the market (world)
    8 -> 9   the orchards (world)
    9 -> 10  the avenue in dressed flagstones
    10 -> 11 every heart street in dressed flagstones, the two hamlets dropped and the third shrunk (world)

    $U measure76.py <dir>       # prints, writes measures.json here
"""
import json, pathlib, sys

import numpy as np
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common76 as C  # noqa: E402
import measure50 as M  # noqa: E402
import measure62  # noqa: E402,F401
import measure66  # noqa: E402  (M.intended is G8L-66's from here)
import land76 as L  # noqa: E402
import world66 as W66  # noqa: E402
import world76 as W  # noqa: E402

BASE = M.intended
wb = measure62.world_to_box
H, SQ = L.heart(), L.grow(L.P.square(), 3)
MINE = {
    2: wb(W.poly_mask(W66.FIELDS4)),
    3: M.to_world(L.lawn_mask(4) > 0.02),
    4: M.to_world(L.grow(C.band(5), 5)) | wb(W.poly_mask([W.ESTATE]) | W.line_mask(W.PATH, 5)),
    6: M.to_world((L.grow(C.band(7), 3) & H) | SQ),
    7: wb(W.poly_mask([W.MARKET])),
    8: wb(W.poly_mask(W.ORCHARDS)),
    9: M.to_world(L.P62.masks()[12] | SQ),
    10: M.to_world(L.grow(C.band(11), 3) & H) | wb(np.logical_or.reduce(
        [W.W62.spot_mask(h, W.SHAPE) for h in W.W62.HAMLETS])),
}


def mine(n):
    return nd.binary_dilation(MINE[n], iterations=8) if n in MINE else np.zeros_like(BASE(1))


def intended(n):
    return BASE(n) | mine(n)


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
