"""G8L-89: G8L-84's continuity measure (measure84 over g8l-80/render80.sh renders, same box and threshold) with this
task's intended changes per pair added:

    3 -> 4   the heart lawn toward the fields' green and its path grown back (the same at 4 to 12, so no other pair)
    8 -> 9   the field behind the arena given back to the countryside (land89.arena_zone), the tournament ground at its
             new place (TOUR_POLY moved)

The gravel's new tone is the same at 5 to 12 (4 -> 5 already holds the band); the star at 12 is 11 -> 12's.

    $U measure89.py <dir>       # prints, writes measures.json here
"""
import json, pathlib, sys

import numpy as np
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-84")]
import measure84 as M84  # noqa: E402
import land89 as L89  # noqa: E402

M = M84.M
ARENA = M.to_world(L89.arena_zone(L89.src("land", 8))[..., 0] > 0.02)
dx, dy = L89.TOUR_SHIFT
TOUR = M.to_world(nd.binary_dilation(L89.poly([L89.TOUR_POLY]) | L89.poly([[(x + dx, y + dy) for x, y in L89.TOUR_POLY]]),
                                     iterations=4 * L89.K))
LAWN = M.to_world(L89.L84.poly([L89.L84.HEART]))
BASE = M84.intended


def intended(n):
    m = BASE(n)
    if n == 8:
        m = m | nd.binary_dilation(ARENA | TOUR, iterations=8)
    if n == 3:
        m = m | nd.binary_dilation(LAWN, iterations=8)
    return m


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
