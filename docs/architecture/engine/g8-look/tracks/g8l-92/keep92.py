"""G8L-92: the keep's foot. Its yard (content/village/paint/yards/keep.webp, 4 px per dp, painted for a 2 x 2 keep that is
1 x 1 since G8L-68) was all but empty, so the tower stood on bare grass. Now a small ring of beaten earth round the foot,
its earth the training ground's own painted earth (yards/training_dummy.webp, a clear patch tiled with mirrors, no new
painting), and a contact shadow inside it, east of the foot (the sun is from the left). The engine moves the yard with
the keep (generate-skirts.ts yardRaster) and fades its back half; the keep itself is not moved or scaled.

    U=/tmp/g8l80/py/run
    $U keep92.py apply     # reads the wave 20 file kept on the first run under ~/.cache/g8l92/work/yard
"""
import json, pathlib, shutil, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
YARDS = ROOT / "content/village/paint/yards"
WORK = pathlib.Path.home() / ".cache/g8l92/work/yard"
PATCH = (32, 20)  # px: the clear earth patch looked for in the painted yards
EARTH_FROM = ("training_dummy", "tent", "forge", "windmill")

RING = (25, 12)  # dp: the ring's outer radii round the foot
EARTH = 0.7  # the earth's value x: the yard's apron calm and the day grade lift it (CALM.apron lift 11)
SHADOW = (18, 8, 2.5, 0.42)  # dp: the contact shadow's radii, its offset east, the earth x at its core
EDGE = 2.5  # dp: the ring's ragged edge, a noise this wide


def apply():
    WORK.mkdir(parents=True, exist_ok=True)
    keep = WORK / "keep.webp"
    if not keep.exists():
        shutil.copyfile(YARDS / "keep.webp", keep)
    y = json.loads((YARDS / "yards.json").read_text())["keep"]
    old = Image.open(keep).convert("RGBA")
    w, h = old.size
    k = w / y["box"]["w"]  # px per dp
    gx, gy = y["corner"]
    cx = ((gx - gy) * 24 - y["box"]["x"]) * k  # the 1 x 1 footprint's centre: its top corner, 12 dp down
    cy = ((gx + gy) * 12 + 12 - y["box"]["y"]) * k
    # the earth: the quietest fully opaque, earth-coloured patch of the painted yards (fewest marks, so its tile's
    # repeat does not read)
    best = None
    pw, ph = PATCH
    for name in EARTH_FROM:
        t = np.asarray(Image.open(YARDS / f"{name}.webp").convert("RGBA"), float)
        op = (t[..., 3] > 250).astype(int)
        ii = np.pad(op.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        s = ii[ph:, pw:] - ii[:-ph, pw:] - ii[ph:, :-pw] + ii[:-ph, :-pw]
        for yy, xx in zip(*np.nonzero(s == pw * ph)):
            q = t[yy : yy + ph, xx : xx + pw, :3]
            if q[..., 0].mean() - q[..., 1].mean() < 8:
                continue  # grass, not earth
            hf = np.abs(q - nd.gaussian_filter(q, (3, 3, 0))).mean()
            if best is None or hf < best[0]:
                best = (hf, name, xx, yy, q)
    assert best, "no clear earth patch"
    _, src_, xx, yy, p = best
    tile = np.vstack([np.hstack([p, p[:, ::-1]]), np.hstack([p[::-1], p[::-1, ::-1]])])
    reps = (h // tile.shape[0] + 1, w // tile.shape[1] + 1, 1)
    big = np.tile(tile, reps)
    rng = np.random.default_rng(7)
    layers = []
    for _ in range(3):  # three shifted, flipped copies averaged, so the tile's repeat does not read
        L = np.roll(big, (rng.integers(ph), rng.integers(pw)), (0, 1))
        layers.append((L[:, ::-1] if rng.integers(2) else L)[:h, :w])
    earth = np.mean(layers, 0)
    m = earth.mean((0, 1))
    earth = m + (earth - nd.gaussian_filter(earth, (10, 10, 0))) * 1.6  # the tiles' light steps out (no lattice),
    # the averaging's lost contrast back
    Y, X = np.mgrid[:h, :w].astype(float)
    rx, ry = RING
    e = np.sqrt(((X - cx) / (rx * k)) ** 2 + ((Y - cy) / (ry * k)) ** 2)
    noise = nd.gaussian_filter(np.random.default_rng(92).standard_normal((h, w)), 1.2 * k)
    noise /= noise.std()
    edge = 1 - (EDGE * k) / (rx * k) * (0.6 * noise)
    a = np.clip((edge - e) / (4.0 / rx), 0, 1) ** 1.5  # a soft, worn edge, not a cut-out
    sx, sy, off, core = SHADOW
    d = np.sqrt(((X - cx - off * k) / (sx * k)) ** 2 + ((Y - cy) / (sy * k)) ** 2)
    shade = 1 - (1 - core) * np.clip(1.25 - d, 0, 1)
    rgb = earth * EARTH * shade[..., None]
    out = np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)
    o = np.asarray(old)
    keep_old = o[..., 3] > out[..., 3]  # the old yard's faint smudges stay where they are stronger
    out[keep_old] = o[keep_old]
    to = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else YARDS
    Image.fromarray(out, "RGBA").save(to / "keep.webp", "WEBP", lossless=True, exact=True)
    print("patch", src_, xx, yy, "centre", round(cx), round(cy))


if __name__ == "__main__":
    {"apply": apply}[sys.argv[1]]()
