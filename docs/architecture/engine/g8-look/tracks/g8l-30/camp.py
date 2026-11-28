"""G8L-30: level 1's camp fire as the heart of the camp (paint list, "Level 1"), the hint and mask of its Klein paint-over.

    uv run --no-project --with numpy --with pillow python -I camp.py

Reads <cache>/camp.ground.png, the live day ground of level 1 over BOX at 4 px per dp (ground.ts), and writes
<cache>/camp.mask.png (the clearing: an irregular oval round the fire pulled toward the camp, and the worn ends of the
three tracks that meet there, feathered; the forge's and fountain's plots kept out, they stand on it from level 2) and
<cache>/camp.hint.png (the ground with the mask tinted a flat warm brown, the hint of where to paint).
"""
import pathlib
import numpy as np
from PIL import Image

CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-30"
BOX = (-120, 190, 290, 160)  # map dp: x, y, w, h
K = 4
BROWN = (128, 98, 66)
TINT = 0.85  # attempts 1 and 2: 0.55, through which Klein kept the campfire's pale plot patch as a grey square
FIRE = (12.5, 11.5)  # the fire's centre, grid
CENTRE = (11.75, 10.7)  # the clearing's, pulled toward the camp (north); attempt 1 (12.0, 10.95)
RADIUS = 2.25  # cells; attempt 1: 1.75, no wider than the road junction it lay on
# the tracks that meet at the fire, as grid polylines from the clearing outward: the main street west (gy 10, the
# well's and tent's fronts), the street north to the hall, the south road
TRACKS = [[(12.0, 10.5), (10.5, 10.5), (9.0, 10.5)], [(11.8, 10.2), (11.5, 9.0), (11.5, 7.8)],
          [(12.5, 12.2), (12.5, 13.6)]]
KEEP_OUT = [((12, 7), (2, 2)), ((10, 13), (2, 2))]  # forge, fountain: footprint corner, size


def hashn(seed, i, j):
    h = (seed ^ (i * 374761393) ^ (j * 668265263)) & 0xFFFFFFFF
    h = (h ^ (h >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967295


def noise(seed, x, y):
    i, j = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    h = np.vectorize(lambda a, b: hashn(seed, int(a), int(b)))
    a = h(i, j) * (1 - u) + h(i + 1, j) * u
    b = h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u
    return 2 * (a * (1 - v) + b * v) - 1


def seg_dist(px, py, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(px - ax - t * dx, py - ay - t * dy), t


def mask() -> np.ndarray:
    w, h = BOX[2] * K, BOX[3] * K
    ys, xs = np.mgrid[0:h, 0:w]
    x, y = BOX[0] + (xs + 0.5) / K, BOX[1] + (ys + 0.5) / K
    u, v = x / 48, 2 * y / 48
    gx, gy = v + u, v - u
    n = 0.7 * noise(30, gx / 0.6, gy / 0.6) + 0.3 * noise(31, gx / 0.25, gy / 0.25)
    # the clearing: a distance in cells from its centre, wobbling by a third of a cell
    d = np.hypot(gx - CENTRE[0], gy - CENTRE[1])
    a = np.clip((RADIUS + 0.35 * n - d) / 0.25, 0, 1)
    # each track: half a cell wide at the clearing, narrowing and fading to nothing at its far end
    for line in TRACKS:
        for p, q in zip(line, line[1:]):
            dist, t = seg_dist(gx, gy, p, q)
            along = (line.index(p) + t) / (len(line) - 1)
            half = 0.62 - 0.3 * along + 0.12 * n
            a = np.maximum(a, np.clip((half - dist) / 0.15, 0, 1) * np.clip((1 - along) / 0.35, 0, 1))
    for (cx, cy), (sx, sy) in KEEP_OUT:
        dx = np.maximum.reduce([cx - gx, np.zeros_like(gx), gx - (cx + sx)])
        dy = np.maximum.reduce([cy - gy, np.zeros_like(gy), gy - (cy + sy)])
        a = np.minimum(a, np.clip((np.hypot(dx, dy) - 0.15) / 0.3, 0, 1))
    return (255 * a * a * (3 - 2 * a)).astype(np.uint8)


def main() -> None:
    g = Image.open(CACHE / "camp.ground.png").convert("RGBA")
    flat = Image.new("RGB", g.size, (90, 100, 70))
    flat.paste(g.convert("RGB"), mask=g.getchannel("A"))
    m = Image.fromarray(mask())
    assert m.size == g.size, (m.size, g.size)
    m.save(CACHE / "camp.mask.png")
    hint = Image.composite(Image.blend(flat, Image.new("RGB", g.size, BROWN), TINT), flat, m)
    hint.save(CACHE / "camp.hint.png")
    hint.resize((g.width // 2, g.height // 2)).save(CACHE / "camp.hint.small.png")
    print("mask cover", round(float((np.array(m) > 128).mean()), 3))


if __name__ == "__main__":
    main()
