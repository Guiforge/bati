"""G8L-24b: the warm light the new building spills on its yard and its neighbours' fronts, made from pass 3's painted
burst (17bf773e1, no new paid call): its rays blurred away, its motes and grain kept, laid in a wide soft falloff with no edge.

    python3 -I spill.py

Drawn screened (mixBlendMode "screen" in the app, the same screen in film), so it lightens what it lies on and never
covers it. Writes assets/images/village/iso/rituel/spill.webp (448 x 320).
"""
import io, pathlib, subprocess
import numpy as np
from PIL import Image, ImageFilter
ROOT = pathlib.Path(__file__).resolve().parents[6]
OUT = ROOT / "assets/images/village/iso/rituel"
W, H = 448, 320
WARM = np.array([240.0, 168.0, 72.0])  # rawColors.isoLueur

# pass 3's burst, no longer shipped: read from the commit that shipped it
raw = subprocess.run(["/usr/bin/git", "-C", str(ROOT), "show", "17bf773e1:assets/images/village/iso/rituel/burst.webp"],
                     check=True, capture_output=True).stdout
burst = Image.open(io.BytesIO(raw)).convert("RGBA").resize((W, H), Image.LANCZOS)
b = np.asarray(burst).astype(float)
grain = np.asarray(burst.convert("L").filter(ImageFilter.GaussianBlur(3))).astype(float) / 255
yy, xx = np.mgrid[0:H, 0:W]
r = np.hypot((xx - W / 2) / (W / 2), (yy - H * 0.55) / (H * 0.5))
fall = np.clip(1 - r, 0, 1) ** 2.6  # no edge anywhere: it reaches zero smoothly
a = np.clip(fall * (0.75 + 0.5 * (grain - grain.mean())), 0, 1)
col = WARM * (0.85 + 0.15 * grain[..., None])
col = np.minimum(col, [255, 205, 130])
Image.fromarray(np.dstack([col, a * 255]).round().astype(np.uint8)).save(OUT / "spill.webp", quality=90, method=6)
print("spill.webp", W, H)
