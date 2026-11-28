"""G8L-89 on a world tile, no model call: of the market's two identical hooped-cover carts (terrain_22.v8, levels 8 to
12), the east one mirrored and its cover re-toned to faded ochre (plain cloth), so they read as two carts.

    python3 -I world89.py apply    # from wave 19's tile, snapshotted on the first run
"""
import json, pathlib, shutil, sys

import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOL = ROOT / "assets/images/village/iso/sol"
WORK = pathlib.Path.home() / ".cache/g8l89/work/w19"
TILE, ORIGIN, TILE_DP = "terrain_22.v8", (250, 146), (591, 999)  # world50.TILES
CART = (312, 434, 18, 15)  # dp: the east cart's centre and the half-size of the box mirrored
OCHRE = (1.1, 0.8, 0.42)  # the cover's cloth, per channel of its value


def apply():
    WORK.mkdir(parents=True, exist_ok=True)
    o = WORK / f"{TILE}.webp"
    if not o.exists():
        shutil.copyfile(SOL / f"{TILE}.webp", o)
    im = Image.open(o).convert("RGB")
    k = im.size[0] / TILE_DP[0]
    cx, cy, hw, hh = CART
    x0, y0 = round((cx - hw - ORIGIN[0]) * k), round((cy - hh - ORIGIN[1]) * k)
    x1, y1 = round((cx + hw - ORIGIN[0]) * k), round((cy + hh - ORIGIN[1]) * k)
    patch = np.asarray(im.crop((x0, y0, x1, y1)), float)
    flip = patch[:, ::-1].copy()
    lum = flip.mean(-1, keepdims=True)
    sat = flip.max(-1, keepdims=True) - flip.min(-1, keepdims=True)
    cover = np.clip((lum - 135) / 25, 0, 1) * np.clip(1 - (sat - 150) / 30, 0, 1)  # cream cloth, not the orange fruit
    flip = flip * (1 - cover) + lum * np.array(OCHRE) * cover
    h, w = patch.shape[:2]
    yy, xx = np.mgrid[:h, :w]
    ell = (((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    m = np.clip((1 - ell) / 0.35, 0, 1)[..., None]  # feathered ellipse: the earth round it blends back
    out = np.asarray(im, float).copy()
    out[y0:y1, x0:x1] = patch * (1 - m) + flip * m
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(SOL / f"{TILE}.webp", "WEBP", quality=90, method=6)
    pp = ROOT / "scripts/provenance.json"
    p = json.loads(pp.read_text())
    e = p[f"assets/images/village/iso/sol/{TILE}.webp"]
    tag = " G8L-89: the market's east hooped-cover cart mirrored, its cover re-toned to faded ochre (docs/architecture/engine/g8-look/tracks/g8l-89/world89.py, no model call)."
    e["how"] = e["how"].split(" G8L-89:")[0] + tag
    pp.write_text(json.dumps(p, indent=2, ensure_ascii=False) + "\n")
    Image.fromarray(np.concatenate([patch, out[y0:y1, x0:x1]], 1).astype(np.uint8)).resize(
        (4 * 2 * w, 4 * h), Image.LANCZOS).save(pathlib.Path.home() / ".cache/g8l89/cart.jpg")


if __name__ == "__main__":
    {"apply": apply}[sys.argv[1]]()
