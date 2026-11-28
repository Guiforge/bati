"""G8L-30: the plot patches (G8L-03 `plots-lNN` dressings) of the buildings the frozen layout moved.

    uv run --no-project --with numpy --with pillow python land.py

Level 1's three moved buildings keep their calm plot: the patch is cut out and laid again at the new plot (G8L-14's
move_plots.py, tracks/g8l-10), the canvas and its box grown to fit, so every level 1 building stands on the same kind
of ground. The others are erased (alpha only, the footprint grown 0.9 cell, feathered 0.3), so the interior meadow
under them shows: the land closes over. Run once on the committed paint (the erase multiplies alpha, so a rerun
deepens the feather). No paid call. G8L-18c's land.py is the same erase for the layout before.
"""
import json, pathlib
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[6]
GP = ROOT / "content/village/map/ground-paint.json"
DIR = ROOT / "content/village/paint/ground"
# building: old footprint corner, size, the dressing its patch is in (layout before G8L-26)
# building: footprint size, old corner, new corner (plots-l01)
MOVES = {
    "tent": ((2, 2), (5, 8), (3, 8)),
    "well": ((1, 1), (7, 14), (8, 9)),
    "training_dummy": ((1, 1), (7, 0), (4, 1)),
}
MOVE_MARGIN = 0.9  # the ragged patch reaches about 0.8 cell past the footprint
OLD = {
    "quarry": ([3, 0], [2, 2], "plots-l03.webp"),  # the dummy's new plot [4, 1] stands on it
    "druid_grove": ([-3, -5], [2, 2], "plots-l05.webp"),  # under the monument's square from 10, bare from 5 to 9
}
GROW, FEATHER = 0.9, 0.3


def erase(spec: dict, src: str, c: list, s: list, grow: float, feather: float) -> None:
    """The alpha of `src` cut to nothing within `grow` cells of the footprint, back to whole over `feather`."""
    e = next(e for e in spec["day"] if e["source"] == src)
    b = e["box"]
    im = Image.open(DIR / src).convert("RGBA")
    k = im.width / b["w"]
    ys, xs = np.mgrid[0 : im.height, 0 : im.width]
    x, y = b["x"] + (xs + 0.5) / k, b["y"] + (ys + 0.5) / k
    u, v = x / 48, 2 * y / 48
    gx, gy = v + u, v - u
    dx = np.maximum.reduce([c[0] - gx, np.zeros_like(gx), gx - (c[0] + s[0])])
    dy = np.maximum.reduce([c[1] - gy, np.zeros_like(gy), gy - (c[1] + s[1])])
    keep = np.clip((np.hypot(dx, dy) - grow) / feather, 0, 1)
    keep = keep * keep * (3 - 2 * keep)
    a = np.array(im)
    before = (a[..., 3] > 10).sum()
    a[..., 3] = (a[..., 3] * keep).astype(np.uint8)
    Image.fromarray(a).save(DIR / src, "WEBP", quality=92, method=6, exact=True)
    print(src, "opaque px", before, "->", (a[..., 3] > 10).sum())


def move(spec: dict, src: str) -> None:
    """Each patch of MOVES cut out of `src` and laid again translated by its plot's move; the canvas grows to fit."""
    e = next(e for e in spec["day"] if e["source"] == src)
    b = e["box"]
    img = np.array(Image.open(DIR / src).convert("RGBA"))
    h, w = img.shape[:2]
    k = w / b["w"]
    ys, xs = np.mgrid[0:h, 0:w]
    x, y = b["x"] + (xs + 0.5) / k, b["y"] + (ys + 0.5) / k
    u, v = x / 48, 2 * y / 48
    gx, gy = v + u, v - u
    pieces = []
    for name, (s, old, new) in MOVES.items():
        m = ((gx > old[0] - MOVE_MARGIN) & (gx < old[0] + s[0] + MOVE_MARGIN) & (gy > old[1] - MOVE_MARGIN)
             & (gy < old[1] + s[1] + MOVE_MARGIN) & (img[..., 3] > 0))
        pieces.append((m, np.where(m[..., None], img, 0).astype(np.uint8), new[0] - old[0], new[1] - old[1]))
        print(name, int(m.sum()), "px")
    for m, _, _, _ in pieces:
        img[m] = 0
    offs = [(round(24 * (dx - dy) * k), round(12 * (dx + dy) * k)) for _, _, dx, dy in pieces]
    nx0, ny0 = min(0, *(o[0] for o in offs)), min(0, *(o[1] for o in offs))
    nx1, ny1 = max(w, *(w + o[0] for o in offs)), max(h, *(h + o[1] for o in offs))
    out = np.zeros((ny1 - ny0, nx1 - nx0, 4), np.uint8)
    out[-ny0 : -ny0 + h, -nx0 : -nx0 + w] = img
    for (m, piece, _, _), (ox, oy) in zip(pieces, offs):
        sub = out[oy - ny0 : oy - ny0 + h, ox - nx0 : ox - nx0 + w]
        sub[m] = piece[m]
    yy, xx = np.nonzero(out[..., 3])
    cx0, cy0, cx1, cy1 = xx.min(), yy.min(), xx.max() + 1, yy.max() + 1
    out = out[cy0:cy1, cx0:cx1]
    Image.fromarray(out).save(DIR / src, "WEBP", quality=92, method=6, exact=True)
    e["box"] = {"x": round(float(b["x"] + (nx0 + cx0) / k), 3), "y": round(float(b["y"] + (ny0 + cy0) / k), 3),
                "w": round(out.shape[1] / k, 3), "h": round(out.shape[0] / k, 3)}
    print(src, "box", e["box"])


def main() -> None:
    spec = json.loads(GP.read_text())
    move(spec, "plots-l01.webp")
    for c, s, src in OLD.values():
        erase(spec, src, c, s, GROW, FEATHER)
    pp = DIR / "provenance.json"
    prov = json.loads(pp.read_text())
    for src in {v[2] for v in OLD.values()} | {"plots-l01.webp"}:
        if "G8L-30" not in prov[src]["how"]:
            what = "tent, well and dummy patches moved to their new plots" if src == "plots-l01.webp" else "the patches of the buildings moved away erased (alpha only)"
            prov[src]["how"] += f"; G8L-30 (tracks/g8l-30/land.py): {what}"
    GP.write_text(json.dumps(spec, indent=2) + "\n")
    pp.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    fringe()



def fringe() -> None:
    """The tent's old patch left a sliver past MOVE_MARGIN on its north side (gx 4.3..6.3, gy 6.85..7.7): cut."""
    spec = json.loads(GP.read_text())
    e = next(e for e in spec["day"] if e["source"] == "plots-l01.webp")
    b = e["box"]
    im = np.array(Image.open(DIR / "plots-l01.webp").convert("RGBA"))
    k = im.shape[1] / b["w"]
    ys, xs = np.mgrid[0 : im.shape[0], 0 : im.shape[1]]
    u, v = (b["x"] + (xs + 0.5) / k) / 48, 2 * (b["y"] + (ys + 0.5) / k) / 48
    gx, gy = v + u, v - u
    cut = (gx > 4.3) & (gx < 6.3) & (gy > 6.85) & (gy < 7.7)
    print("fringe px", int((cut & (im[..., 3] > 0)).sum()))
    im[cut, 3] = 0
    Image.fromarray(im).save(DIR / "plots-l01.webp", "WEBP", quality=92, method=6, exact=True)


if __name__ == "__main__":
    main()
