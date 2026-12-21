"""PR4 item 3: at levels 1 to 3 the island's lawn was much darker than the countryside around it, with a hard
outline: the north lobe read as a pond. The rim paint (land-lNN.webp) is melted into the countryside over a band
inside its outline: its low-frequency tone moved to the countryside's (the day terrain tiles that level draws), and
its texture cross-faded toward them right at the edge. Written as melt-lNN.webp; land-lNN.webp stays the stream's
source, so the water is untouched. No paint call. Run from the repo root."""
import json
import numpy as np
from PIL import Image, ImageDraw

G = "content/village/paint/ground/"
BOX_X, BOX_Y, BOX_W = -638, -230, 1156
BAND = 70  # dp inside the outline where the lawn melts
lay = json.load(open("content/village/map/layout.json"))["terrain"]
art = json.load(open("content/village/map/art.json"))["world"]


def countryside(level, w, h, k):
    """The day countryside of `level` sampled at each paint pixel (k px per dp)."""
    out = np.zeros((h, w, 3))
    ys, xs = np.mgrid[0:h, 0:w]
    dx, dy = BOX_X + (xs + 0.5) / k, BOX_Y + (ys + 0.5) / k
    for t in lay:
        a = t["art"]
        for v in t.get("variants", []):
            if v["fromLevel"] <= level:
                a = v["art"]
        img = np.array(Image.open(art[a]["day"]).convert("RGB")).astype(float)
        r = t["rect"]
        th, tw = img.shape[:2]
        inside = (dx >= r["x"]) & (dx < r["x"] + r["w"]) & (dy >= r["y"]) & (dy < r["y"] + r["h"])
        u = ((dx - r["x"]) / r["w"] * tw).astype(int).clip(0, tw - 1)
        v = ((dy - r["y"]) / r["h"] * th).astype(int).clip(0, th - 1)
        out[inside] = img[v[inside], u[inside]]
    return out


def box(x, rad):
    """Two passes of a (2 rad + 1) box blur, edges clamped."""
    n = 2 * rad + 1
    for _ in range(2):
        for ax in (0, 1):
            pad = [(0, 0), (0, 0)]
            pad[ax] = (rad + 1, rad)
            cs = np.cumsum(np.pad(x, pad, mode="edge"), axis=ax)
            hi = np.take(cs, range(n, cs.shape[ax]), axis=ax)
            lo = np.take(cs, range(0, cs.shape[ax] - n), axis=ax)
            x = (hi - lo) / n
    return x


def low(rgb, alpha, rad):
    """Alpha-weighted box blur of an RGB float array."""
    def bl(x):
        return box(x, rad)
    wsum = bl(alpha) + 1e-6
    return np.stack([bl(rgb[..., c] * alpha) / wsum for c in range(3)], -1)


for level in (1, 2, 3):
    land = np.array(Image.open(f"{G}land-l{level:02d}.webp").convert("RGBA")).astype(float)
    h, w = land.shape[:2]
    k = w / BOX_W
    a = land[..., 3] / 255
    rgb = land[..., :3]
    # depth inside the outline, 0 at the edge, 1 at BAND dp and beyond
    rad = int(BAND * k / 2)
    # the island's outer outline only: the holes inside the paint (plots, the heart) are no edge
    inside = Image.fromarray(((a > 0.5) * 255).astype(np.uint8)).copy()  # fromarray shares a read-only buffer
    ImageDraw.floodfill(inside, (0, 0), 128)
    b = box((np.array(inside) != 128).astype(float), rad)
    depth = np.clip((b - 0.5) / 0.5, 0, 1)
    wt = (1 - depth * depth * (3 - 2 * depth))  # 1 at the edge, 0 deep inside
    c = countryside(level, w, h, k)
    tone = low(c, np.ones_like(a), int(12 * k)) - low(rgb, a, int(12 * k))
    out = rgb + wt[..., None] * tone
    out = out + (wt**2)[..., None] * 0.6 * (c - out)  # the countryside's own grass at the very edge
    res = np.dstack([np.clip(out, 0, 255), land[..., 3]]).astype(np.uint8)
    Image.fromarray(res, "RGBA").save(f"{G}melt-l{level:02d}.webp", quality=90, method=6)
