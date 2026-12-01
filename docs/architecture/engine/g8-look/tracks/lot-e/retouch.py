# Lot E (2026-12-01): local pixel retouches of existing ground paintings, no model call.
#   uv run --no-project --with numpy --with pillow --with scipy python -I docs/architecture/engine/g8-look/tracks/lot-e/retouch.py dressing|smear|yards ...
# 1. dressing-l01.webp, dressing-l01-03.webp: the small pieces (red logs, pink stump discs, specks) cut away; the
#    staked plots, the only large pieces, kept. The land paintings' own stepping stones lie under the discs.
# 2. land-l01.webp: the black spiky smear in the grass north of the tent and well (map dp about -25,124) covered by
#    a feathered clone of the grass 70 px below it.
# 3. paint/yards/barn.webp: its earth ran to the box's bottom edge, a straight cut under the barn once it moved a cell
#    north (R3-CA-02); faded out above the edge along an irregular line.
# Steps 1 and 2 are idempotent: a second run finds nothing small left and clones grass onto grass.
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

GROUND = Path(__file__).resolve().parents[6] / "content/village/paint/ground"
LARGE = 120 * 60  # a staked plot's bounding box is far larger; a log or a disc far smaller


def drop_small(name: str) -> None:
    path = GROUND / name
    im = np.array(Image.open(path).convert("RGBA"))
    labels, n = ndimage.label(im[..., 3] > 0)
    kept = 0
    for i, sl in enumerate(ndimage.find_objects(labels), start=1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if h * w < LARGE:
            im[..., 3][labels == i] = 0
        else:
            kept += 1
    print(f"{name}: {n} pieces, {kept} kept")
    Image.fromarray(im).save(path, "WEBP", quality=92, alpha_quality=100, exact=True)


def clone(name: str, box: tuple[int, int, int, int], dy: int, dx: int = 0) -> None:
    path = GROUND / name
    src = Image.open(path).convert("RGBA")
    x0, y0, x1, y1 = box
    patch = src.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy))
    w, h = x1 - x0, y1 - y0
    mask = Image.new("L", (w, h), 0)
    yy, xx = np.mgrid[0:h, 0:w]
    r = ((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2
    mask = Image.fromarray((np.clip((1.15 - r) / 0.45, 0, 1) * 255).astype(np.uint8))
    mask = mask.filter(ImageFilter.GaussianBlur(2))
    src.paste(patch, (x0, y0), mask)
    print(f"{name}: cloned {box} from dy {dy} dx {dx}")
    src.save(path, "WEBP", quality=92, alpha_quality=100, exact=True)


def feather_bottom(name: str, start: int, depth: int, seed: int = 5) -> None:
    """A yard painted to its box's bottom edge is cut there in a straight line: fade it out above the edge instead, by
    an irregular line (a smoothed random offset per column), so the earth ends as painted ground does."""
    path = Path(__file__).resolve().parents[6] / "content/village/paint/yards" / name
    im = np.array(Image.open(path).convert("RGBA")).astype(np.float32)
    h, w = im.shape[:2]
    rng = np.random.default_rng(seed)
    wobble = ndimage.gaussian_filter1d(rng.normal(0, 1, w), 9)
    wobble = wobble / (np.abs(wobble).max() or 1) * depth * 0.45
    y = np.arange(h)[:, None]
    t = np.clip((h - start - y + wobble[None, :]) / depth, 0, 1)  # 1 above the band, 0 at the edge
    im[..., 3] *= t * t * (3 - 2 * t)
    print(f"{name}: bottom {start} px faded over {depth} px")
    Image.fromarray(im.round().astype(np.uint8)).save(path, "WEBP", lossless=True)


if __name__ == "__main__":
    steps = sys.argv[1:]  # each step ran once, in this order; dressing-l01-03.webp was then dropped from content
    if "dressing" in steps:
        for name in ("dressing-l01.webp", "dressing-l01-03.webp"):
            if (GROUND / name).exists():
                drop_small(name)
    if "smear" in steps:
        clone("land-l01.webp", (1198, 680, 1252, 734), dy=70)
    if "yards" in steps:
        feather_bottom("barn.webp", start=8, depth=60)
