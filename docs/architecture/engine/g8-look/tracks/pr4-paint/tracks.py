"""PR4 item 3, part 2: at levels 1 to 3 the two roads that leave the island (roads --json `ends`: east along gy 10.5,
south along gx 12.5, the same lines at the three levels) stopped dead in the grass. Each goes on as a trodden track
over the countryside tiles those levels draw (terrain_21, its t3 stamp, terrain_22; levels 4 and up draw other
variants), fading out a few cells past the level 3 island: the tile's own grass moved toward beaten earth under a soft,
wandering band, its texture kept. The bake derives the .recul and .nuit files from these sources. No paint call.
Reads the tiles at BASE, writes them in place. Run from the repo root."""
import io
import json
import subprocess
import numpy as np
from PIL import Image

BASE = "840732a1e"
SOL = "assets/images/village/iso/sol/"
TILES = ["terrain_21", "terrain_21.t3", "terrain_22"]
CELL = 48
DIRT = np.array([164.0, 140.0, 98.0])  # beaten earth, source (unreceded) colour
WIDTH = 15.0  # dp across at full strength
# (start cell, step per cell, cells at full strength, cells of fade)
TRACKS = [((14.0, 10.5), (1, 0), 7.5, 3.0), ((12.5, 13.0), (0, 1), 7.0, 2.5)]
# each level's two road ends, as TRACKS' start points (east, south): roads --json `ends` at [14,10]/[12,13] (level 1),
# [15,10]/[12,16] (2), [18,10]/[12,16] (3)
ENDS = {1: [(14.0, 10.5), (12.5, 13.0)], 2: [(15.0, 10.5), (12.5, 16.0)], 3: [(18.0, 10.5), (12.5, 16.0)]}
ROAD = 22.0  # dp across where the track leaves the road
LEVELS = {"terrain_21": (1, 2), "terrain_21.t3": (3,), "terrain_22": (1, 2, 3)}  # the levels drawing each tile
rects = {t["art"]: t["rect"] for t in json.load(open("content/village/map/layout.json"))["terrain"]}


def project(gx, gy):
    return ((gx - gy) * CELL / 2, (gx + gy) * CELL / 4)


def noise(x, y, seed):
    """Smooth value noise of map dp, two octaves, in [-1, 1]."""
    out = np.zeros_like(x)
    for f, a in ((1 / 23.0, 0.65), (1 / 9.0, 0.35)):
        r = np.random.default_rng(seed)
        g = r.uniform(-1, 1, (64, 64))
        u, v = x * f, y * f
        i, j = np.floor(u).astype(int) % 64, np.floor(v).astype(int) % 64
        fu, fv = u - np.floor(u), v - np.floor(v)
        fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
        n = (g[i, j] * (1 - fu) * (1 - fv) + g[(i + 1) % 64, j] * fu * (1 - fv)
             + g[i, (j + 1) % 64] * (1 - fu) * fv + g[(i + 1) % 64, (j + 1) % 64] * fu * fv)
        out += a * n
        seed += 1
    return out


def strength(x, y, levels=(1, 2, 3), past=None):
    """0..1: how much of each map point is track: the shared track, and the first two cells past the road ends of
    `levels`. `past`, a level: only from that level's road ends on (the lawn of that level, not under its road)."""
    s = np.zeros_like(x)
    for k, ((gx, gy), (dx, dy), full, fade) in enumerate(TRACKS):
        p0 = np.array(project(gx, gy))
        d = np.array(project(gx + dx, gy + dy)) - p0  # one cell along the road, dp
        L = np.hypot(*d)
        t = ((x - p0[0]) * d[0] + (y - p0[1]) * d[1]) / L  # dp along
        n = (-(x - p0[0]) * d[1] + (y - p0[1]) * d[0]) / L  # dp across
        n = n + 3.0 * noise(x, y, 11 + k)  # the edge wanders
        along = np.clip(1 - (t / L - full) / fade, 0, 1) * (t > -L)
        half = WIDTH / 2 * (0.75 + 0.25 * along)
        across = np.clip(1 - (np.abs(n) - half * 0.55) / (half * 0.9), 0, 1)
        across = across * across * (3 - 2 * across)
        worn = np.clip(0.8 + 0.35 * noise(x * 2.1, y * 2.1, 41 + k), 0, 1)  # grass breaking through
        mine = along**1.3 * across * worn
        for lv in levels:
            e = (np.array(project(*ENDS[lv][k])) - p0) @ d / L / L  # the road end, cells along this track
            u = t / L - e  # cells past the road end
            near = np.clip(1 - (u - 2) / 1.5, 0, 1) * np.clip((u + 0.8) / 0.4, 0, 1)
            near = near * near * (3 - 2 * near)
            hb = ROAD / 2 + (half - ROAD / 2) * np.clip(u / 2, 0, 1)
            ab = np.clip(1 - (np.abs(n) - hb * 0.6) / (hb * 0.7), 0, 1)
            wb = np.clip(0.95 + 0.2 * noise(x * 2.1, y * 2.1, 41 + k), 0, 1)
            mine = np.maximum(mine, near * ab * ab * (3 - 2 * ab) * wb)
        if past is not None:
            e = (np.array(project(*ENDS[past][k])) - p0) @ d / L / L
            mine = mine * np.clip((t / L - e + 0.8) / 0.4, 0, 1)
        s = np.maximum(s, mine)
    return s


def box(img, rad):
    """Two passes of a (2 rad + 1) box blur over the first two axes, edges clamped."""
    n = 2 * rad + 1
    for _ in range(2):
        for ax in (0, 1):
            pad = [(0, 0)] * img.ndim
            pad[ax] = (rad + 1, rad)
            cs = np.cumsum(np.pad(img, pad, mode="edge"), axis=ax)
            img = (np.take(cs, range(n, cs.shape[ax]), axis=ax) - np.take(cs, range(0, cs.shape[ax] - n), axis=ax)) / n
    return img


def main():
    for name in TILES:
        path = f"{SOL}{name}.webp"
        src = Image.open(io.BytesIO(subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{path}"])))
        mode = src.mode
        c = np.array(src.convert("RGB")).astype(float)
        h, w = c.shape[:2]
        r = rects[name.split(".")[0]]
        ys, xs = np.mgrid[0:h, 0:w]
        x = r["x"] + (xs + 0.5) * r["w"] / w
        y = r["y"] + (ys + 0.5) * r["h"] / h
        s = strength(x, y, LEVELS[name])[..., None]
        if s.max() == 0:
            continue
        low = box(c, 6)
        out = c + s * (DIRT - low)  # the tone moves to earth, the grass texture stays
        res = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
        res.convert(mode).save(path, quality=90, method=6)
        print(name, "track px", int((s[..., 0] > 0.1).sum()))


if __name__ == "__main__":
    main()
