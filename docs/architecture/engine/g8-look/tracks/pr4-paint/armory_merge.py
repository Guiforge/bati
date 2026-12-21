"""PR4 item 2, round 3: the armory's legendary stage from the chosen Klein candidate (armory_paint.py). The candidate
is laid over the top of the building, everything above CUT (its new roofs and tower), blended into the shipped
painting over RAMP px; below, the shipped pixels and alpha are kept to the byte (racks, mannequins, door, ground
plate and its cleaned edge, the stage anchor and light points). Klein kept the lower walls in place (under 4 % of
their pixels differ by more than 40 levels); its small colour drift, measured on the walls just under the cut, is
taken out. Alpha above the cut is the magenta key measured on the candidate's own corners, the fringe despilled.
The night: above the cut, relight.py's night of the new day (comme_avant=False), as the other stages' nights are
made (G8L-96 did the same for the barn); below it, the shipped night, blended over the same ramp. Usage: python3 armory_merge.py <candidate.png> <relight dir>.
The relight tools left the repo in e9a1ee7f6: <relight dir> holds scripts/bld and scripts/iso from e9a1ee7f6^."""
import io
import pathlib
import subprocess
import sys
import numpy as np
from PIL import Image, ImageFilter

DIR = pathlib.Path("content/village/buildings/armory")
BASE = "af65efa72"  # the round 2 collage, the shipped painting this lays the candidate on
CUT, RAMP = 720, 40  # the candidate fully above CUT - RAMP, the shipped painting fully from CUT down

day_p = DIR / "legendary.jour.webp"
raw = subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{day_p}"])
d = np.array(Image.open(io.BytesIO(raw)).convert("RGBA")).astype(float)
c = np.array(Image.open(sys.argv[1]).convert("RGB")).astype(float)
h, w = d.shape[:2]

bg = np.median(np.concatenate([c[:40, :40].reshape(-1, 3), c[:40, -40:].reshape(-1, 3)]), 0)
key = np.clip((np.sqrt(((c - bg) ** 2).sum(-1)) - 40) / 60, 0, 1)
# the background is not flat magenta: specks off the building keyed in. Keep the key only near its solid body
solid = Image.fromarray(((key > 0.5) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
key *= np.array(solid.filter(ImageFilter.MaxFilter(9))) / 255
walls = d[CUT:CUT + 180, :, 3] > 250
drift = (c[CUT:CUT + 180][walls] - d[CUT:CUT + 180, :, :3][walls]).mean(0)
col = c - drift
inner = np.array(Image.fromarray((key * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))) / 255
spill = 1 - inner
col[..., 0] -= spill * np.maximum(col[..., 0] - col[..., 1], 0) * 0.8
col[..., 2] -= spill * np.maximum(col[..., 2] - col[..., 1], 0) * 0.8

m = np.clip((CUT - np.arange(h)) / RAMP, 0, 1)[:, None] * np.ones((1, w))
mm = m[..., None]
rgb = d[..., :3] * (1 - mm) + col * mm
alpha = d[..., 3] * (1 - m) + key * 255 * m
out = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 255)]).astype(np.uint8)
Image.fromarray(out, "RGBA").save(day_p, quality=90, method=6)
print("drift", drift.round(1), "bg", bg.round(), "bbox", Image.open(day_p).getbbox())

sys.path[:0] = [str(pathlib.Path(sys.argv[2]) / "bld"), str(pathlib.Path(sys.argv[2]) / "iso")]
import relight  # noqa: E402

# the new top's night by relight (comme_avant=False: the silhouette moved), then the shipped night kept below the cut
# with the same ramp: its lit window (a Klein night repaint under doorway_legendary_0) and the rest stay to the byte
night_p = DIR / "legendary.nuit.webp"
relight.ecrire(day_p, night_p, comme_avant=False)
lit = np.array(Image.open(night_p).convert("RGBA")).astype(float)
raw = subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{night_p}"])
n = np.array(Image.open(io.BytesIO(raw)).convert("RGBA")).astype(float)
nrgb = n[..., :3] * (1 - mm) + lit[..., :3] * mm
night = np.dstack([np.clip(nrgb, 0, 255), out[..., 3]]).astype(np.uint8)
Image.fromarray(night, "RGBA").save(night_p, quality=90, method=6)
