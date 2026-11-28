"""G8L-89: the gain that makes the field laid into level 9's land (land89.arena) render as level 8 shows it.

    $U fit89.py <render-8.png> <render-9.png> <land|night> [<day still at 8>]   # same camera (png --focus barn
    --zoom 1.6 at 8 and 9); by night SIFT finds too little, so the camera is located on the day still of that view

Finds the still's px <-> map dp by SIFT on level 8's composite (locate76), then over the arena zone: the render at 8
over the render at 9, blurred 10 dp, per channel (gain), and the ratio of their detail (std of what a 3 dp blur takes
out), both multiplied into WORK/arena-gain-<kind>.npz (so a second fit refines the first).
"""
import json, pathlib, runpy, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import land89 as M  # noqa: E402

r8p, r9p, kind = sys.argv[1:4]
lp = sys.argv[4] if len(sys.argv) > 4 else r8p
M.C.WORK = M.WORK
argv = sys.argv
sys.argv = ["locate76", lp, "8"]
runpy.run_path(str(HERE.parent / "g8l-76/locate76.py"), run_name="__main__")
sys.argv = argv
loc = json.loads((M.WORK / f"loc-{pathlib.Path(lp).stem}.json").read_text())
A = np.array(loc["M"])
o = loc["origin"]
r8 = np.asarray(Image.open(r8p).convert("RGB"), float)
r9 = np.asarray(Image.open(r9p).convert("RGB"), float)
s = M.arena_zone(M.src(kind, 8))[..., 0]
yy, xx = np.mgrid[: M.H, : M.W]
dpx, dpy = xx / M.K + M.AREA[0], yy / M.K + M.AREA[1]
cx, cy = (dpx - o[0]) * 2, (dpy - o[1]) * 2
sx, sy = A[0, 0] * cx + A[0, 1] * cy + A[0, 2], A[1, 0] * cx + A[1, 1] * cy + A[1, 2]
inside = (sx >= 0) & (sy >= 0) & (sx < r8.shape[1] - 1) & (sy < r8.shape[0] - 1)
z = (s > 0.5) & inside
print("zone px", int(z.sum()), "of", int((s > 0.5).sum()), "px/dp", round(loc["scale_px_per_dp"], 2))


def at(img, sig):
    b = nd.gaussian_filter(img, (sig, sig, 0)) if sig else img
    return np.dstack([nd.map_coordinates(b[..., c], [sy[z], sx[z]], order=1) for c in range(3)])[0]


k = loc["scale_px_per_dp"]
lo8, lo9 = at(r8, 10 * k), at(r9, 10 * k)
gain_z = lo8 / np.maximum(lo9, 1)
hf8 = (at(r8, 0) - at(r8, 3 * k)).std()
hf9 = (at(r9, 0) - at(r9, 3 * k)).std()
detail = float(np.clip(hf8 / max(hf9, 1e-3), 0.6, 1.8))
gain = np.ones((M.H, M.W, 3))
gain[z] = np.clip(gain_z, 0.5, 2.0)
w = z.astype(float)
sm = nd.gaussian_filter(gain * w[..., None], (10 * M.K, 10 * M.K, 0)) / np.maximum(nd.gaussian_filter(w, 10 * M.K), 1e-3)[..., None]
sm[nd.gaussian_filter(w, 10 * M.K) < 1e-3] = 1
g = M.WORK / f"arena-gain-{kind}.npz"
if g.exists():
    prev = np.load(g)
    sm, detail = sm * prev["gain"], detail * float(prev["detail"])
np.savez_compressed(g, gain=sm.astype(np.float32), detail=detail)
print(json.dumps({"gain_mean": np.round(gain_z.mean(0), 3).tolist(), "detail": round(detail, 3),
                  "hf8": round(float(hf8), 2), "hf9": round(float(hf9), 2)}))
