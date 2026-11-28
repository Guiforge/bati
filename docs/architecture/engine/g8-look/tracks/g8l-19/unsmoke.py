"""G8L-19 (A7): take the painted smoke off the mythic forge's facade, now that the engine draws a moving one.

The smoke is a pale, unsaturated veil over the dark wall between the hearth and the eaves: those pixels, in that box only,
are masked and inpainted (OpenCV Telea) from the wall around them. Alpha is kept. Run from the repo root with
`uv run --no-project --with opencv-python-headless --with numpy --with pillow python <this> [--preview DIR]`.
"""
import sys

import cv2
import numpy as np
from PIL import Image

BOX = (505, 560, 650, 790)  # x0, y0, x1, y1 in the 896 x 1152 painting
preview = sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv else None
for side in ("jour", "nuit"):
    path = f"content/village/buildings/forge/mythic.{side}.webp"
    rgba = np.array(Image.open(path).convert("RGBA"))
    rgb = np.ascontiguousarray(rgba[..., :3])
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    x0, y0, x1, y1 = BOX
    mask = np.zeros(rgb.shape[:2], np.uint8)
    sub = hsv[y0:y1, x0:x1]
    # smoke: pale and grey; the wall is darker, the fire and windows saturated
    pale = (sub[..., 1] < 60) & (sub[..., 2] > (95 if side == "jour" else 70))
    mask[y0:y1, x0:x1] = np.where(pale & (rgba[y0:y1, x0:x1, 3] > 200), 255, 0)
    mask = cv2.dilate(mask, np.ones((5, 5), np.uint8))
    fixed = cv2.inpaint(rgb, mask, 6, cv2.INPAINT_TELEA)
    out = np.dstack([fixed, rgba[..., 3]])
    if preview:
        Image.fromarray(mask).save(f"{preview}/unsmoke-mask-{side}.png")
        Image.fromarray(out).crop((440, 520, 700, 840)).save(f"{preview}/unsmoke-{side}.png")
    else:
        Image.fromarray(out).save(path, "WEBP", quality=92, method=6)
    print(side, int(mask.sum() / 255), "px")
