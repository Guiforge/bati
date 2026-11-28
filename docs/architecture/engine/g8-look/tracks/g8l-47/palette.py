"""G8L-47 point 4: the buildings' family against the ground, in CIELAB (L* value, C* chroma), on the app stills.
Buildings (and props) = pixels where the full still (`<p>-level-NN-day-max.png`) differs from the land alone
(`<p>-terrain-level-NN-day.png`, same framing) by more than 40; ground = pixels within 6 of it. Rows 12 to 75 % only
(the scrims). Median L* and C*, and the 90th percentile of C* (what shouts).

    uv run --no-project --with numpy --with pillow python -I palette.py before after
"""
import json, pathlib, sys

import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent


def lab(a):
    c = a / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ np.array([[0.4124, 0.2126, 0.0193], [0.3576, 0.7152, 0.1192], [0.1805, 0.0722, 0.9505]])
    xyz /= [0.9505, 1.0, 1.089]
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    L = 116 * f[..., 1] - 16
    return L, np.hypot(500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2]))


def measure(p, n):
    full = np.asarray(Image.open(HERE / f"{p}-level-{n:02d}-day-max.png").convert("RGB"), float)
    land = np.asarray(Image.open(HERE / f"{p}-terrain-level-{n:02d}-day.png").convert("RGB"), float)
    h = min(full.shape[0], land.shape[0])
    full, land = full[:h], land[:h]
    d = np.abs(full - land).max(-1)
    rows = np.zeros(h, bool)
    rows[int(0.12 * h) : int(0.75 * h)] = True
    L, C = lab(full)
    out = {}
    for name, m in (("buildings", (d > 40) & rows[:, None]), ("ground", (d < 6) & rows[:, None])):
        out[name] = {"L": round(float(np.median(L[m])), 1), "C": round(float(np.median(C[m])), 1),
                     "C90": round(float(np.percentile(C[m], 90)), 1)}
    return out


if __name__ == "__main__":
    res = {p: {n: measure(p, n) for n in (1, 3, 6, 9, 12)} for p in sys.argv[1:]}
    print(json.dumps(res, indent=1))
    mf = HERE / "measures.json"
    allm = json.loads(mf.read_text()) if mf.exists() else {}
    allm["palette"] = {**allm.get("palette", {}), **res}
    mf.write_text(json.dumps(allm, indent=1, sort_keys=True) + "\n")
