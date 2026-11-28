# G8L-83: the firelight's radial profile on a level's night ground raster. usage: profile83.py ROOT LEVEL X Y
# Luma (Rec. 601) and HSV saturation, mean of 8 directions (ground distance, the vertical counted twice as the light
# does), each sample the mean of a 5 x 5 dp window of opaque pixels; prints one line per distance.
import math, re, sys
import numpy as np
from PIL import Image

# or: profile83.py PREVIEW.rgba X0 Y0 W FX FY (a preview83 raster of the map rect at X0, Y0, W dp wide)
ims = {}
if sys.argv[1].endswith(".rgba"):
    import struct
    b = open(sys.argv[1], "rb").read()
    pw, ph = struct.unpack(">II", b[:8])
    ims["p"] = np.frombuffer(b[8:], np.uint8).reshape(ph, pw, 4).astype(float)
    x0, y0, dw = float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
    tiles = [("p", dw, dw * ph / pw, x0, y0)]
    n, fx, fy = sys.argv[1].split("/")[-1], float(sys.argv[5]), float(sys.argv[6])
else:
    root, n, fx, fy = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
    mod = open(f"{root}/content/village/generated/ground-raster/level-{n:02d}-night.ts").read()
    tiles = [(m[1], int(m[3]), int(m[2]), int(m[4]), int(m[5])) for m in re.finditer(
        r'key: "([^"]+)",\s*rect: \{ h: (\d+), w: (\d+), x: (-?\d+), y: (-?\d+) \}', mod)]
def px(x, y):
    for key, w, h, tx, ty in tiles:
        if tx <= x < tx + w and ty <= y < ty + h:
            if key not in ims: ims[key] = np.asarray(Image.open(f"{root}/{key}").convert("RGBA")).astype(float)
            a = ims[key]; k = a.shape[1] / w
            return a[int((y - ty) * k), int((x - tx) * k)]
    return None
def sample(x, y):
    vals = [p for dx in range(-2, 3) for dy in range(-2, 3) if (p := px(x + dx, y + dy)) is not None and p[3] > 250]
    if not vals: return None
    r, g, b = np.mean(vals, axis=0)[:3]
    mx, mn = max(r, g, b), min(r, g, b)
    return 0.299 * r + 0.587 * g + 0.114 * b, (mx - mn) / mx if mx else 0
print(f"{n}  d(dp)  luma mean [min..max over 8 dirs]  sat mean")
for d in range(0, 241, 20):
    ls, ss = [], []
    for k in range(8):
        a = k * math.pi / 4
        s = sample(fx + d * math.cos(a), fy + d * math.sin(a) / 2)
        if s: ls.append(s[0]); ss.append(s[1])
    if ls: print(f"  {d:4d}  {np.mean(ls):6.1f} [{min(ls):5.1f}..{max(ls):5.1f}]  {np.mean(ss):.2f}")
