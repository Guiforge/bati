"""High road option A: the old plot's stain at the south-east corner, cloned over with the neighbouring ground.

    uv run --no-project --with numpy --with pillow python vacate.py [--preview DIR]

The land paintings of levels 8 to 12 (content/village/paint/ground/land-lNN.webp, drawn as each level's rim) carry,
under the bridge's old plot at [18, 17], a dark blue-grey streak the bridge's pool left in the repaints. The bridge
now stands on the stream at (1, 10)-(2, 10), so the streak is a stain on open meadow. Its pixels (bluer than green,
inside a box round the old plot) grown by a few pixels and feathered are replaced by the same painting's pixels one
step down-left along the painted path, so the path and the grass run on through it; the alpha is kept, so the rim's
edge does not move. Levels 1 to 7 are not touched (no stain there). No model call. Run once: it reads and writes the
committed paint, and a rerun finds no stain to clone.
"""

import json
import pathlib
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[6]
DIR = ROOT / "content/village/paint/ground"
LEVELS = ["08", "09", "10", "11", "12"]
# the stain's box in the paintings' pixels (2 px per dp over the box x -638, y -230): about cells (18, 18) to (20, 20)
BOX = (1270, 1300, 1410, 1470)
SHIFT = (-46, 16)  # the source: one step down-left along the painted path
GROW, FEATHER = 8, 3


def clone(n: str) -> tuple[Image.Image, int]:
    im = Image.open(DIR / f"land-l{n}.webp").convert("RGBA")
    a = np.asarray(im).astype(np.float32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    m = np.zeros(al.shape, bool)
    x0, y0, x1, y1 = BOX
    sub = (b[y0:y1, x0:x1] > g[y0:y1, x0:x1] + 4) & (b[y0:y1, x0:x1] > r[y0:y1, x0:x1]) & (al[y0:y1, x0:x1] > 40)
    m[y0:y1, x0:x1] = sub
    count = int(m.sum())
    mask = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * GROW + 1))
    mask = np.asarray(mask.filter(ImageFilter.GaussianBlur(FEATHER))).astype(np.float32)[..., None] / 255
    dx, dy = SHIFT
    src = np.roll(a, (-dy, -dx), axis=(0, 1))  # src[y, x] = a[y + dy, x + dx]
    out = a.copy()
    out[..., :3] = a[..., :3] * (1 - mask) + src[..., :3] * mask
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), "RGBA"), count


def main() -> None:
    preview = sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv else None
    prov_file = DIR / "provenance.json"
    prov = json.loads(prov_file.read_text())
    for n in LEVELS:
        im, count = clone(n)
        print(f"land-l{n}: {count} stain pixels")
        if count == 0:
            continue
        if preview:
            im.save(pathlib.Path(preview) / f"land-l{n}.png")
            continue
        im.save(DIR / f"land-l{n}.webp", "WEBP", quality=90, method=6, exact=True)
        e = prov[f"land-l{n}.webp"]
        e["how"] += (
            " High road option A (docs/architecture/engine/g8-look/tracks/high-road-a/vacate.py): the old plot's"
            " stain at [18, 17] cloned over with the ground one step down-left along the path, alpha kept, no model call."
        )
    if not preview:
        prov_file.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
