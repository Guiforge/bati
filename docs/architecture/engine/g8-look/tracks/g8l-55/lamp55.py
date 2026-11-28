"""G8L-55: lanterne_2's night lit. relight.py kept its glass a dim amber; at level 11 the lamps are the street's lights,
so the panes are lit warm and a small soft halo is laid round the lamp (alpha only where the halo is, the sprite's
own alpha kept elsewhere). Reads the kept original night (WORK/lamp), so it can be re-run.

    uv run --no-project --with numpy --with pillow --with scipy python -I lamp55.py
"""
import json, pathlib

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
ACC = ROOT / "assets/images/village/iso/accessoires"
ORIG = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-55/lamp/lanterne_2.nuit.orig.webp"
GLOW = np.array([255, 206, 128], float)

day = np.asarray(Image.open(ACC / "lanterne_2.webp").convert("RGBA"), float)
night = np.asarray(Image.open(ORIG).convert("RGBA"), float)
r, g, b, a = (day[..., i] for i in range(4))
glass = (r > 160) & (g > 130) & (b < 170) & (r - b > 40) & (a > 200)
glass[:, 125:] = False  # the pole's lit side is not glass
glass[:135] = False  # nor the hook above the lamp
glass = nd.binary_opening(glass, iterations=1)
lit = nd.gaussian_filter(glass.astype(float), 0.8)
rgb = night[..., :3] * (1 - 0.85 * lit[..., None]) + GLOW * 0.85 * lit[..., None]
halo = nd.gaussian_filter(glass.astype(float), 12)
halo = np.clip(halo / max(halo.max(), 1e-6), 0, 1) * 0.55
al = night[..., 3] / 255
out_a = al + halo * (1 - al)
out_rgb = (rgb * al[..., None] + GLOW * (halo * (1 - al))[..., None]) / np.maximum(out_a, 1e-6)[..., None]
o = np.dstack([np.clip(out_rgb, 0, 255), np.clip(out_a * 255, 0, 255)]).astype(np.uint8)
o[o[..., 3] == 0, :3] = 0
Image.fromarray(o, "RGBA").save(ACC / "lanterne_2.nuit.webp", "WEBP", quality=92, method=6, exact=True)
pp = ROOT / "scripts/provenance.json"
p = json.loads(pp.read_text())
key = "assets/images/village/iso/accessoires/lanterne_2.nuit.webp"
tag = "; G8L-55 (docs/architecture/engine/g8-look/tracks/g8l-55/lamp55.py)"
p[key]["how"] = p[key]["how"].split(tag)[0] + tag + ": the panes lit warm and a soft halo laid round the lamp, no model call"
pp.write_text(json.dumps(p, indent=2, ensure_ascii=False) + "\n")
print("glass px", int(glass.sum()))
