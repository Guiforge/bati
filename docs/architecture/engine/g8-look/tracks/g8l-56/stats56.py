"""G8L-56: compare a still with its target: mean RGB, value percentiles and HSV saturation, whole frame and by band
(top 40 %, middle, bottom), and the brightest warm point. Usage: python3 stats56.py a.png b.png ..."""
import sys

import numpy as np
from PIL import Image


def stats(p):
    a = np.asarray(Image.open(p).convert("RGB").resize((512, 640)), float)
    y = a @ [0.299, 0.587, 0.114]
    mx, mn = a.max(-1), a.min(-1)
    s = (mx - mn) / np.maximum(mx, 1)
    out = []
    for name, sl in (("all", slice(0, 640)), ("top", slice(0, 256)), ("mid", slice(256, 448)), ("bot", slice(448, 640))):
        r = a[sl].reshape(-1, 3)
        out.append(f"{name}: rgb {r.mean(0).round(0).astype(int).tolist()} v p10/50/90 "
                   f"{np.percentile(y[sl], [10, 50, 90]).round(0).astype(int).tolist()} sat {s[sl].mean():.2f}")
    warm = y * ((a[..., 0] - a[..., 2]) > 60)
    i = np.unravel_index(warm.argmax(), warm.shape)
    out.append(f"warmest bright point at (x {i[1]}, y {i[0]}) of 512x640")
    return out


for p in sys.argv[1:]:
    print(p.split("/")[-1], *stats(p), sep="\n  ")
