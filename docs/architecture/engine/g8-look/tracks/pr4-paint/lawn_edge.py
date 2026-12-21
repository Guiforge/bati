"""PR4 item 3: at levels 1 to 3 the island's lawn was much darker than the countryside around it, with a hard
outline: the north lobe read as a pond. The rim paint (land-lNN.webp) is melted into the countryside over a band
inside its outline: its low-frequency tone moved to the countryside's (the day terrain tiles that level draws), and
its texture cross-faded toward them right at the edge. Written as melt-lNN.webp; land-lNN.webp stays the stream's
source, so the water is untouched. No paint call. Run from the repo root."""
# Round 2: the band read as a light, saturated, airbrushed halo: the countryside it melted into was the tiles' day
# files, already calmed and graded as countryside, and the ground raster calms and grades the paint again, as island
# where its share is high. The band now takes the tiles' sources' texture, and its tone is laid as the inverse of the
# ground raster's grade at its share (grade.py), so it renders at the countryside's own tone. The roads' tracks
# (tracks.py, run first) go on over the band from each level's road ends. At level 3, the straight seam between the
# rim and the interior paint west of the fountain (an enclosed hole, so no outline) is feathered too.
import sys
import json
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import tracks  # noqa: E402
from grade import box, island_share, land as graded, unland  # noqa: E402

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
        img = np.array(Image.open(art[a]["day"].replace(".recul.webp", ".webp")).convert("RGB")).astype(float)
        r = t["rect"]
        th, tw = img.shape[:2]
        inside = (dx >= r["x"]) & (dx < r["x"] + r["w"]) & (dy >= r["y"]) & (dy < r["y"] + r["h"])
        u = ((dx - r["x"]) / r["w"] * tw).astype(int).clip(0, tw - 1)
        v = ((dy - r["y"]) / r["h"] * th).astype(int).clip(0, th - 1)
        out[inside] = img[v[inside], u[inside]]
    return out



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
    share = island_share(level, BOX_X, BOX_Y, w, h, k)
    r = int(12 * k)
    out = rgb + (wt**1.5 * 0.85)[..., None] * (c - rgb)  # the countryside's own grass toward the edge
    want = unland(graded(low(c, np.ones_like(a), r), np.zeros_like(a)), share)  # renders as the countryside's tone
    out = out + wt[..., None] * (want - low(out, a, r))
    ys, xs = np.mgrid[0:h, 0:w]
    tx, ty = BOX_X + (xs + 0.5) / k, BOX_Y + (ys + 0.5) / k
    st = tracks.strength(tx, ty, (level,), past=level)[..., None]
    dirt = unland(graded(np.broadcast_to(tracks.DIRT, out.shape), np.zeros_like(a)), share)
    out = out + st * (dirt - box(out, 6))
    alpha = land[..., 3]
    if level == 3:
        # the seam: an enclosed hole's straight edge, x -192 dp, y 96 to 300 dp (west of the fountain)
        hole = (np.array(inside) == 0).astype(float)
        fade = np.clip(1 - box(hole, int(14 * k)) / 0.5, 0, 1)
        fade = np.clip(fade + 0.25 * tracks.noise(tx, ty, 71), 0, 1)
        win = (np.clip((tx + 235) / 15, 0, 1) * np.clip((-140 - tx) / 15, 0, 1)
               * np.clip((ty - 80) / 15, 0, 1) * np.clip((320 - ty) / 15, 0, 1))
        alpha = alpha * (1 - win * (1 - fade * fade * (3 - 2 * fade)))
    res = np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)
    Image.fromarray(res, "RGBA").save(f"{G}melt-l{level:02d}.webp", quality=90, method=6)
