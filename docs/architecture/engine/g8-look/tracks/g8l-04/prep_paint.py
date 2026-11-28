"""G8L-04: the chosen road paint as two ground-paint sources, pre-compensated for the day veil like G8L-02's sources.

    uv run --no-project --with numpy --with pillow --with scipy python prep_paint.py <paint png> <mask dir> <repo root>
<mask dir> holds inputs.py's mask-l12.png and paving-l12.png. Writes under content/village/paint/roads/ (WebP q92):
  cobbles.webp  the paint as Klein made it, worn cobbles on the paved square: for the road_paving and road_stones looks
  earth.webp    the same paint with the square's cobbles replaced by packed earth quilted from the paint's own earth
                roads: for road_earth, so a camp's roads and square near the fire are earth, not the later cobbles
The veil compensation is p' = (p - 0.2948 cream) / 0.7052 (g8l-02/prep_sources.py). The earth is a 0 $ stand-in: the
image guard stopped a second Klein batch (report.md).
"""
import pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, MASKS, ROOT = (pathlib.Path(a) for a in sys.argv[1:4])
CREAM, VEIL_A = np.array([242.0, 226.0, 180.0]), 1 - (1 - 0.18) * (1 - 0.14)
OUT = ROOT / "content/village/paint/roads"
PATCH, STEP = 32, 16


def quilt(paint: np.ndarray, roads: np.ndarray, region: np.ndarray, seed: int = 4) -> np.ndarray:
    """`region` refilled with PATCH-pixel squares of earth drawn from inside `roads`, overlapped STEP apart under a
    raised-cosine window, each turned 0 or 180 degrees: a texture with no seam and no repeat."""
    rng = np.random.default_rng(seed)
    inside = nd.binary_erosion(roads, iterations=PATCH // 2 + 2)
    ys, xs = np.nonzero(inside)
    win = np.outer(np.hanning(PATCH), np.hanning(PATCH))[..., None]
    acc = np.zeros(paint.shape)
    wsum = np.zeros(paint.shape[:2] + (1,))
    y0, y1 = np.nonzero(region.any(axis=1))[0][[0, -1]]
    x0, x1 = np.nonzero(region.any(axis=0))[0][[0, -1]]
    for y in range(y0 - PATCH, y1 + 1, STEP):
        for x in range(x0 - PATCH, x1 + 1, STEP):
            i = rng.integers(len(ys))
            sy, sx = ys[i] - PATCH // 2, xs[i] - PATCH // 2
            patch = paint[sy:sy + PATCH, sx:sx + PATCH]
            if rng.random() < 0.5:
                patch = patch[::-1, ::-1]
            ty, tx = max(y, 0), max(x, 0)
            h, w = min(y + PATCH, paint.shape[0]) - ty, min(x + PATCH, paint.shape[1]) - tx
            if h <= 0 or w <= 0:
                continue
            py, px = ty - y, tx - x
            acc[ty:ty + h, tx:tx + w] += patch[py:py + h, px:px + w] * win[py:py + h, px:px + w]
            wsum[ty:ty + h, tx:tx + w] += win[py:py + h, px:px + w]
    filled = acc / np.maximum(wsum, 1e-6)
    a = np.clip(nd.gaussian_filter(region.astype(float), 3), 0, 1)[..., None]
    return paint * (1 - a) + filled * a


def save(name: str, px: np.ndarray) -> None:
    rgb = np.clip((px - VEIL_A * CREAM) / (1 - VEIL_A), 0, 255)
    Image.fromarray(rgb.round().astype(np.uint8), "RGB").save(OUT / name, "WEBP", quality=92, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    paint = np.asarray(Image.open(SRC).convert("RGB").resize((1712, 1760), Image.LANCZOS)).astype(float)
    roads = np.asarray(Image.open(MASKS / "mask-l12.png")) > 127
    paving = np.asarray(Image.open(MASKS / "paving-l12.png")) > 127
    region = nd.binary_dilation(paving, iterations=6)
    save("cobbles.webp", paint)
    save("earth.webp", quilt(paint, roads & ~region, region))
