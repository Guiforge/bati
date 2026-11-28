"""Moves each moved building's calm plot patch in its plots-lNN.webp to the new plot (G8L-10/14).

    python3 docs/architecture/engine/g8-look/tracks/g8l-10/move_plots.py

The patch is the painted pixels over the old plot's diamond grown by MARGIN cells; it is cut out (alpha 0) and laid
again, translated by the plot's move in map dp. The canvas and its ground-paint.json box grow when the new plot
falls outside them. Run once from the pre-move sources: it reads the old cells below, not the layout.
"""
import json
import pathlib

import numpy as np
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[6]
PAINT = ROOT / "content/village/paint/ground"
GP = ROOT / "content/village/map/ground-paint.json"
CELL = 48
MARGIN = 0.6
# source, footprint, old corner, new corner
MOVES = [
    ("plots-l01.webp", (3, 3), (8, 7), (7, 4)),  # heroes_hall
    ("plots-l02.webp", (2, 3), (14, 11), (3, 3)),  # archery_range
    ("plots-l04.webp", (2, 2), (0, 5), (-1, 4)),  # windmill
    ("plots-l08.webp", (1, 2), (19, 11), (18, 17)),  # high_road
]


def project(gx, gy):
    return ((gx - gy) * CELL / 2, (gx + gy) * CELL / 4)


def diamond(corner, fp):
    x0, y0 = corner[0] - MARGIN, corner[1] - MARGIN
    x1, y1 = corner[0] + fp[0] + MARGIN, corner[1] + fp[1] + MARGIN
    return [project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1)]


def main():
    gp = json.loads(GP.read_text())
    for source, fp, old, new in MOVES:
        entry = next(e for e in gp["day"] if e["source"] == source)
        box = entry["box"]
        img = np.array(Image.open(PAINT / source).convert("RGBA"))
        h, w = img.shape[:2]
        k = w / box["w"]  # px per dp, same on both axes
        to_px = lambda p: ((p[0] - box["x"]) * k, (p[1] - box["y"]) * k)
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).polygon([to_px(p) for p in diamond(old, fp)], fill=255)
        m = (np.array(mask) > 0) & (img[..., 3] > 0)
        piece = np.where(m[..., None], img, 0).astype(np.uint8)
        img[m] = 0
        dx, dy = (a - b for a, b in zip(project(*new), project(*old)))
        ox, oy = round(dx * k), round(dy * k)
        # grow the canvas so the moved patch fits
        nx0, ny0 = min(0, ox), min(0, oy)
        nx1, ny1 = max(w, w + ox), max(h, h + oy)
        out = np.zeros((ny1 - ny0, nx1 - nx0, 4), np.uint8)
        out[-ny0 : -ny0 + h, -nx0 : -nx0 + w] = img
        sub = out[oy - ny0 : oy - ny0 + h, ox - nx0 : ox - nx0 + w]
        sub[m] = piece[m]
        # crop to the painted pixels
        ys, xs = np.nonzero(out[..., 3])
        cx0, cy0, cx1, cy1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        out = out[cy0:cy1, cx0:cx1]
        Image.fromarray(out).save(PAINT / source, quality=92, exact=True)
        entry["box"] = {
            "x": round(float(box["x"] + (nx0 + cx0) / k), 3),
            "y": round(float(box["y"] + (ny0 + cy0) / k), 3),
            "w": round(out.shape[1] / k, 3),
            "h": round(out.shape[0] / k, 3),
        }
        print(source, int(m.sum()), "px moved by", (round(dx, 1), round(dy, 1)), "dp, box", entry["box"])
    GP.write_text(json.dumps(gp, indent=2) + "\n")


main()
