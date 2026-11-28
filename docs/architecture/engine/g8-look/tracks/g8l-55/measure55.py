"""G8L-55: G8L-50's continuity measure on the land after this task. Same renders (g8l-50/render50.sh <dir>), same box,
same threshold; the intended mask of each pair is G8L-50's plus what G8L-55 means to change: the paved streets that
appear (pave55.masks: 7 -> 8 the bridge path, 9 -> 10 the main street, 11 -> 12 the square and inner streets) and, at
6 -> 7, the countryside outside both islands (the fields ripen). The rim repaint (rim55.py) is not counted as
intended: it is the same on every level that shares a rim, so whatever it moves outside the masks shows here.

    $U measure55.py <dir>
"""
import json, pathlib, sys

import numpy as np
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-50"), str(HERE)]
import measure50 as M  # noqa: E402
import pave55 as P  # noqa: E402

PAVE = P.masks()
G55 = {7: PAVE[8], 9: PAVE[10] & ~PAVE[8], 11: PAVE[12] & ~PAVE[10]}
BASE = M.intended


def intended(n):
    m = BASE(n)
    if n in G55:
        m |= M.to_world(nd.binary_dilation(G55[n], iterations=8))
    if n == 6:
        m |= ~nd.binary_erosion(M.island(6) & M.island(7), iterations=4)
    return m


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
