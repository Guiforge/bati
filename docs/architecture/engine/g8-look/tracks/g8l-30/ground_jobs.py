"""G8L-30: the hint and mask of the other ground paint-overs (paint_ground.py), each a plot-shaped patch.

    uv run --no-project --with numpy --with pillow python -I ground_jobs.py <job>

Reads <cache>/<job>.ground.png (ground.ts over the job's BOX at 4 px per dp, at its level) and writes <job>.mask.png
(the footprint grown GROW cells with a noisy edge, feathered) and <job>.hint.png (the mask tinted a flat brown).
"""
import pathlib, sys
import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from camp import CACHE, K, BROWN, noise  # noqa: E402

P = lambda gx, gy: (24 * (gx - gy), 12 * (gx + gy))
# job: footprint corner, size, grow (cells), tint, level of its ground crop
JOBS = {
    # level 1's stakes: the plots of the forge and the fountain, which level 2 brings (paint list, "white outlines")
    "stakes_forge": ((12, 7), (2, 2), 0.3, 0.85, 1),
    "stakes_fountain": ((10, 13), (2, 2), 0.3, 0.85, 1),
    # the monument's square, levels 10 to 12: the painting's own flagstones (about [-4..-1, -5..-2]), met by the
    # north street
    "square": ((-4, -5), (3, 3), 0.35, 0.85, 10),
}


def box(job: str) -> tuple[int, int, int, int]:
    (cx, cy), (sx, sy), grow, _, _ = JOBS[job]
    m = grow + 0.9  # context round the patch
    xs = [P(cx - m, cy + sy + m)[0], P(cx + sx + m, cy - m)[0]]
    ys = [P(cx - m, cy - m)[1], P(cx + sx + m, cy + sy + m)[1]]
    return (int(min(xs)), int(min(ys)), int(max(xs) - min(xs)), int(max(ys) - min(ys)))


def mask(job: str) -> np.ndarray:
    (cx, cy), (sx, sy), grow, _, _ = JOBS[job]
    x0, y0, w, h = box(job)
    ys, xs = np.mgrid[0 : h * K, 0 : w * K]
    x, y = x0 + (xs + 0.5) / K, y0 + (ys + 0.5) / K
    u, v = x / 48, 2 * y / 48
    gx, gy = v + u, v - u
    n = 0.7 * noise(sum(map(ord, job)), gx / 0.5, gy / 0.5) + 0.3 * noise(7, gx / 0.2, gy / 0.2)
    dx = np.maximum.reduce([cx - gx, np.zeros_like(gx), gx - (cx + sx)])
    dy = np.maximum.reduce([cy - gy, np.zeros_like(gy), gy - (cy + sy)])
    a = np.clip((grow + 0.12 * n - np.hypot(dx, dy)) / 0.15, 0, 1)
    return (255 * a * a * (3 - 2 * a)).astype(np.uint8)


def main() -> None:
    job = sys.argv[1]
    tint = JOBS[job][3]
    g = Image.open(CACHE / f"{job}.ground.png").convert("RGBA")
    flat = Image.new("RGB", g.size, (90, 100, 70))
    flat.paste(g.convert("RGB"), mask=g.getchannel("A"))
    # only on the level's land: past its last tile the ground raster is empty and the forest terrain shows, so a
    # plot that straddles the island's edge (the fountain's at level 1) is painted on its land part only
    land = np.array(g.getchannel("A"), dtype=np.float32) / 255
    m = Image.fromarray((mask(job) * land).astype(np.uint8))
    assert m.size == g.size, (m.size, g.size)
    m.save(CACHE / f"{job}.mask.png")
    Image.composite(Image.blend(flat, Image.new("RGB", g.size, BROWN), tint), flat, m).save(CACHE / f"{job}.hint.png")


if __name__ == "__main__":
    if sys.argv[1] == "box":
        print(*box(sys.argv[2]))
    else:
        main()
