"""G8L-84: G8L-80's continuity measure (measure80.py over g8l-50/render50.sh renders, same box and threshold) with
this task's intended additions per pair, reported apart:

    4 -> 5   the brook lifted below the druid grove (BROOK_BOX)
    8 -> 9   the tournament ground (land84 TOURNEY and its path, as pasted)

The market (7 -> 8), the orchards (8 -> 9), the gravel (4 -> 5), the lawn (3 -> 4), the flagstones (9 -> 10,
10 -> 11) and the star (11 -> 12) were already intended in measure80; the heart lawn's treatment is the same at
every level 4 to 12, so it moves no pair but 3 -> 4 (the lawn's own mask).

    $U measure84.py <dir>       # renders from tracks/g8l-80/render80.sh; prints, writes measures.json here
"""
import json, pathlib, sys

import numpy as np
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-80"), str(HERE.parent / "g8l-76")]
import measure80 as M80  # noqa: E402
import land84 as L84  # noqa: E402

M = M80.M
TOURNEY = M.to_world(nd.binary_dilation(L84.tourney_mask(), iterations=8 * L84.C.K))
_bx, _by, _bw, _bh = L84.BROOK_BOX
_box = np.zeros(L84.L76.stream().shape, bool)
(_x0, _y0), (_x1, _y1) = L84.C.px(_bx, _by), L84.C.px(_bx + _bw, _by + _bh)
_box[_y0:_y1, _x0:_x1] = True
BROOK = M.to_world(nd.binary_dilation(L84.L76.stream() & _box, iterations=4 * L84.C.K))
BASE = M80.intended


def intended(n):
    m = BASE(n)
    if n == 8:
        m = m | nd.binary_dilation(TOURNEY, iterations=8)
    if n == 4:
        m = m | nd.binary_dilation(BROOK, iterations=8)
    return m


M.intended = intended
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[1])
    r = M.measure(d)
    if len(sys.argv) > 2:  # where the night's outside changes lie, in box px (x0 y0 x1 y1), for one pair
        from PIL import Image
        n, light = int(sys.argv[2]), sys.argv[3]
        a = np.asarray(Image.open(d / f"l{n:02d}-{light}.png").convert("RGB"), np.int16)
        b = np.asarray(Image.open(d / f"l{n + 1:02d}-{light}.png").convert("RGB"), np.int16)
        ch = (np.abs(a - b).max(-1) > M.THRESH) & ~intended(n)
        lab, k = nd.label(nd.binary_dilation(ch, iterations=6))
        for s_ in sorted(nd.find_objects(lab), key=lambda s_: -(s_[0].stop - s_[0].start) * (s_[1].stop - s_[1].start))[:4]:
            print("outside", s_[1].start - 820, s_[0].start - 460, s_[1].stop - 820, s_[0].stop - 460, "dp")
    for k, v in r.items():
        print(f"{k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    (HERE / "measures.json").write_text(json.dumps({d.name: r}, indent=1, sort_keys=True) + "\n")
