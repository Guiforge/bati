"""G8L-81 pass 2: the gold coin, `marks/coin-gold.webp`, derived from G8L-70's painted `medal-mythic.webp` with no model:
its gold ring kept, its brown field re-toned to a gold piece (each pixel's lightness mapped onto gold600 -> gold300,
so the painted grain stays, lit a little from the upper left), feathered into the ring over 4 px.

    python3 -I coin.py <repo root>
"""
import math, pathlib, sys
from PIL import Image

root = pathlib.Path(sys.argv[1])
marks = root / "assets/images/village/marks"
im = Image.open(marks / "medal-mythic.webp").convert("RGBA")
w, h = im.size
cx, cy = w / 2, h / 2
px = im.load()
lo, hi = (0xB0, 0x8A, 0x2E), (0xED, 0xCB, 0x76)  # rawColors gold600, gold300
FIELD, FEATHER = 44.0, 4.0
lum = lambda p: 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]
ls = [lum(px[x, y]) for y in range(h) for x in range(w) if math.hypot(x + 0.5 - cx, y + 0.5 - cy) < FIELD]
l0, l1 = min(ls), max(ls)
for y in range(h):
    for x in range(w):
        dx, dy = x + 0.5 - cx, y + 0.5 - cy
        r = math.hypot(dx, dy)
        k = min(1.0, max(0.0, (FIELD + FEATHER - r) / FEATHER))
        if k <= 0:
            continue
        p = px[x, y]
        t = (lum(p) - l0) / (l1 - l0 or 1)
        t = min(1.0, max(0.0, 0.25 + 0.6 * t + 0.25 * (-(dx + dy) / (2 * FIELD))))
        g = [lo[i] + (hi[i] - lo[i]) * t for i in range(3)]
        px[x, y] = tuple(round(p[i] * (1 - k) + g[i] * k) for i in range(3)) + (p[3],)
im.save(marks / "coin-gold.webp", lossless=True)
