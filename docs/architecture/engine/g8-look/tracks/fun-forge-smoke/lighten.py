"""Forge smoke (fun lot, 2026-12-02): G8L-19c's charcoal puffs read as a dirty patch over the grass once the forge
shrank (its right chimney's smoke rises over the lawn, not over roofs). Pulled toward a pale ash grey, still darker
than the wood smoke, and a little more transparent. Reads the sheet at its G8L-19c state (git show f0be40279:...).

    git show f0be40279:assets/images/village/iso/effects/smoke_forge.webp > <scratch>/smoke_forge.orig.webp
    $U lighten.py <that path>
"""
import pathlib, sys, numpy as np
from PIL import Image
R = pathlib.Path(__file__).resolve().parents[6]
ASH, MIX, ALPHA = np.array([168, 162, 156], float), 0.6, 0.8
a = np.array(Image.open(sys.argv[1]).convert("RGBA")).astype(float)
a[..., :3] = a[..., :3] * (1 - MIX) + ASH * MIX
a[..., 3] *= ALPHA
Image.fromarray(a.round().astype(np.uint8)).save(R / "assets/images/village/iso/effects/smoke_forge.webp", quality=90, method=6)
print("ok")
