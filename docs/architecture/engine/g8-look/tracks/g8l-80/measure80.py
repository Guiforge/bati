"""G8L-80: G8L-76's continuity measure (measure76.py: g8l-50/render50.sh renders, same box and threshold) with this
task's intended changes added per pair, and the share of change inside them reported apart:

    2 -> 3, 3 -> 4  the era-1 plots worked (PLOTS boxes)
    4 -> 5          the gravel band, grown 2.5 to 5 dp
    5 -> 6          the brook's course below the arched bridge (under the canopy from 6)
    6 -> 7          the haystacks
    7 -> 8          the bigger market and its path
    8 -> 9          the orchards repainted
    9 -> 10, 10 -> 11  the flagstones lifted
    11 -> 12        the star

    $U measure80.py <dir>       # prints, writes measures.json here
"""
import json, pathlib, sys

import numpy as np
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-76")]
import common80  # noqa: E402,F401  (C.WORK -> this task's copy of wave 16's land)
import measure76 as M76  # noqa: E402
import land80 as L80  # noqa: E402
import world80 as W80  # noqa: E402

M, wb, L = M76.M, M76.wb, M76.L
nz = L80.noise(80, 25)
W76 = W80.W76
ADD = {
    2: wb(W80.plot_boxes()),
    3: wb(W80.plot_boxes()),
    4: M.to_world(L80.gravel_band(5, nz)),
    5: wb(W80.W.line_mask(W80.COURSE, 20, W80.SHAPE)),
    6: wb(W80.changed("hay", W80.base6(), 30, 1, 3)),
    7: wb(W80.market_mask() | W76.poly_mask([W76.MARKET])),
    8: wb(nd.binary_dilation(W76.poly_mask(W76.ORCHARDS), iterations=24 * W80.K)),
    9: M.to_world(L.grow(common80.C.band(10), 3) & L.heart()),
    10: M.to_world(L.grow(common80.C.band(11), 3) & L.heart()),
    11: M.to_world(L.P62.masks()[12]),
}


def intended(n):
    m = M76.intended(n)
    return m | nd.binary_dilation(ADD[n], iterations=8) if n in ADD else m


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
