"""PR4 item 1, part 3: the mythic windmill body without its painted sails. The Klein candidate (mill_body.py) is laid
only where the sails were: where it differs from the shipped day by more than DIFF, inside a band around the
sails sprite (sails_mythic, dilated) or, for the tips, anywhere near the hub where the candidate is background, opened and closed to drop specks, feathered. Its alpha there is the magenta key
measured on the candidate's own background; elsewhere the shipped pixels and alpha are kept. The night is the
shipped night outside that mask and, inside it, the new day times the mill's night-to-day ratio per channel (the
same median as the sails). No paint call. Usage: python3 mill_merge.py <candidate.png> [out_dir].
The shipped body was laid with round 1's sails sprite (git 52c1744a1); round 3 reshaped it, so a rerun reads that one."""
import io
import subprocess
import sys
import numpy as np
from PIL import Image, ImageFilter

BASE = "840732a1e"
DIR = "content/village/buildings/windmill"
HUB = (455, 471)
DIFF = 38


def at_base(path):
    return Image.open(io.BytesIO(subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{path}"]))).convert("RGBA")


out = sys.argv[2] if len(sys.argv) > 2 else DIR
day = at_base(f"{DIR}/mythic.jour.webp")
night = at_base(f"{DIR}/mythic.nuit.webp")
w, h = day.size
cand = Image.open(sys.argv[1]).convert("RGB").crop((0, 0, w, h))
c = np.array(cand).astype(float)
d = np.array(day).astype(float)
n = np.array(night).astype(float)

# the band: the sails sprite at rest on the hub, its alpha dilated
sails = Image.open(f"{DIR}/elements/sails_mythic.jour.webp").convert("RGBA")
band = Image.new("L", (w, h), 0)
sw, sh = sails.size
band.paste(sails.split()[3], (HUB[0] - sw // 2, HUB[1] - sh // 2))
band = np.array(band.filter(ImageFilter.MaxFilter(1 + 2 * 22))) > 0

# magenta key, measured on the candidate's corners
bg = np.median(np.concatenate([c[:40, :40].reshape(-1, 3), c[:40, -40:].reshape(-1, 3)]), 0)
dist = np.sqrt(((c - bg) ** 2).sum(-1))
key = np.clip((dist - 40) / 60, 0, 1)

# where the sails were: the shipped day differs (colour or alpha) from the candidate
shipped = d[..., :3] * (d[..., 3:] / 255) + bg * (1 - d[..., 3:] / 255)
changed = (np.abs(shipped - c).max(-1) > DIFF) & band
# and every sail tip the band misses: the painted arms are longer than the sprite's in perspective
yy, xx = np.mgrid[0:h, 0:w]
near = np.hypot(xx - HUB[0], yy - HUB[1]) < 430
changed |= near & (key < 0.3) & (d[..., 3] > 0)
band = band | near
m = Image.fromarray((changed * 255).astype(np.uint8))
m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(5))
m = np.array(m.filter(ImageFilter.GaussianBlur(2))) / 255 * band

# despill the magenta fringe within 3 px of the keyed edge: pull r and b toward g
col = c.copy()
inner = np.array(Image.fromarray((key * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))) / 255
spill = (1 - inner)[..., None]
col[..., 0] = col[..., 0] - spill[..., 0] * np.maximum(col[..., 0] - col[..., 1], 0) * 0.8
col[..., 2] = col[..., 2] - spill[..., 0] * np.maximum(col[..., 2] - col[..., 1], 0) * 0.8
a_new = key * 255
mm = m[..., None]
rgb = d[..., :3] * (1 - mm) + col * mm
alpha = d[..., 3] * (1 - m) + a_new * m
alpha[near & (alpha < 12)] = 0  # the blur's last breath of the old tips
Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 255)]).astype(np.uint8), "RGBA").save(
    f"{out}/mythic.jour.webp", quality=90, method=6)

body = (d[..., 3] > 250) & (n[..., :3].sum(-1) < 0.8 * d[..., :3].sum(-1))
ratio = np.array([np.median(n[body, k] / np.maximum(d[body, k], 1)) for k in range(3)])
nrgb = n[..., :3] * (1 - mm) + col * ratio * mm
Image.fromarray(np.dstack([np.clip(nrgb, 0, 255), np.clip(alpha, 0, 255)]).astype(np.uint8), "RGBA").save(
    f"{out}/mythic.nuit.webp", quality=90, method=6)
print("mask px", int((m > 0.5).sum()), "bg", bg.round())
