"""PR4 item 2, round 4: the archery range's legendary stage from the chosen Klein candidate (archery_paint.py), laid
whole (the owner asked for the stage regenerated, not patched). Klein kept the ground patch in place: its outline's
bottom corner lands on the stage anchor [448, 1088] and its rows match the shipped patch within a few px, so nothing of
the shipped painting is kept. Alpha is the magenta key measured on the candidate's own corners, specks off the body
dropped, the fringe despilled. Klein's colour drift is measured on the ground patch (rows 1000 to 1080, opaque in
both) and taken out. The night: relight.py's night of the new day (comme_avant=False), as armory_merge.py. The tap
mask of the stage is re-read from the new alpha (integrate.py's masque). Usage:
python3 archery_merge.py <candidate.png> <relight dir> (relight dir: scripts/bld and scripts/iso from e9a1ee7f6^)."""
import io
import json
import pathlib
import subprocess
import sys
import numpy as np
from PIL import Image, ImageFilter

DIR = pathlib.Path("content/village/buildings/archery_range")
BASE = "802274790"  # the shipped stage this replaces

day_p = DIR / "legendary.jour.webp"
raw = subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{day_p}"])
d = np.array(Image.open(io.BytesIO(raw)).convert("RGBA")).astype(float)
c = np.array(Image.open(sys.argv[1]).convert("RGB")).astype(float)
h, w = d.shape[:2]

bg = np.median(np.concatenate([c[:40, :40].reshape(-1, 3), c[:40, -40:].reshape(-1, 3)]), 0)
key = np.clip((np.sqrt(((c - bg) ** 2).sum(-1)) - 40) / 60, 0, 1)
solid = Image.fromarray(((key > 0.5) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
key *= np.array(solid.filter(ImageFilter.MaxFilter(9))) / 255
both = (d[1000:1080, :, 3] > 250) & (key[1000:1080] > 0.99)
drift = (c[1000:1080][both] - d[1000:1080, :, :3][both]).mean(0)
col = c - drift
inner = np.array(Image.fromarray((key * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))) / 255
spill = 1 - inner
col[..., 0] -= spill * np.maximum(col[..., 0] - col[..., 1], 0) * 0.8
col[..., 2] -= spill * np.maximum(col[..., 2] - col[..., 1], 0) * 0.8
out = np.dstack([np.clip(col, 0, 255), np.clip(key * 255, 0, 255)]).astype(np.uint8)
Image.fromarray(out, "RGBA").save(day_p, quality=90, method=6)

sys.path[:0] = [str(pathlib.Path(sys.argv[2]) / "bld"), str(pathlib.Path(sys.argv[2]) / "iso")]
import relight  # noqa: E402
from integrate import masque, pied  # noqa: E402

alpha = Image.open(day_p).getchannel("A")
print("drift", drift.round(1), "bg", bg.round(), "bbox", alpha.getbbox(), "foot row", pied(alpha, 448, 1088))
relight.ecrire(day_p, DIR / "legendary.nuit.webp", comme_avant=False)

masks_p = DIR / "masks.json"
m = json.loads(masks_p.read_text())
m["masks"]["legendary"] = masque(alpha)
masks_p.write_text(json.dumps(m, indent=2) + "\n")
