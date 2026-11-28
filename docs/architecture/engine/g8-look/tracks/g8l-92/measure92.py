"""G8L-92: G8L-89's continuity measure (measure89 over g8l-80/render80.sh renders, same box and threshold) with this
task's intended changes per pair added:

    3 -> 4   the brook below the wall grown over from 4 (BROOK's corridor)
    7 -> 8   the brook from 8 a dark reflection (the same corridor)
    8 -> 9   the tournament ground laid on level 8's land (TOUR_BOX)

The forest's counter-grade, the lawn's evened light, the gravel's tone and the path's fade are the same at every level
they reach (4 to 12, or all), so they move no pair but the one where they start (3 -> 4 holds the lawn, 4 -> 5 the
gravel band).

    $U measure92.py <dir>       # prints, writes measures.json here
"""
import json, pathlib, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-89")]
import measure89 as M89  # noqa: E402
import land92 as L92  # noqa: E402
import world92 as W92  # noqa: E402

M, L89 = M89.M, M89.L89
x, y, x1, y1 = L92.TOUR_BOX
TOUR = M.to_world(L89.poly([L92.rect(x, y, x1, y1)]))
_im = Image.new("L", (L89.W, L89.H), 0)
ImageDraw.Draw(_im).line([L89.px(*p) for p in W92.BROOK], fill=255, width=1)
BROOK = M.to_world(nd.distance_transform_edt(~(np.asarray(_im) > 0)) / L89.K < W92.CORRIDOR + 3)
BASE = M89.intended


def intended(n):
    m = BASE(n)
    if n in (3, 7):
        m = m | nd.binary_dilation(BROOK, iterations=8)
    if n == 8:
        m = m | nd.binary_dilation(TOUR, iterations=8)
    return m


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
