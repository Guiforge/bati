"""G8L-76: where a still's pixels lie in map dp. SIFT matches between a still and the level's composite (world tiles
plus land, at 2 px per dp), a similarity fitted by RANSAC; prints px = a * dp + b per axis and saves the fit.

    $U locate76.py <still.png> <level>       # writes WORK/loc-<still name>.json
"""
import json, pathlib, sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common76 as C  # noqa: E402

still, n = sys.argv[1], int(sys.argv[2])
comp, o = C.composite(n, 2)
a = cv2.cvtColor(np.clip(comp, 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
b = cv2.cvtColor(np.asarray(Image.open(still).convert("RGB")), cv2.COLOR_RGB2GRAY)
b[int(b.shape[0] * 0.66):] = 0  # the title block and tab bar
s = cv2.SIFT_create(6000)
ka, da = s.detectAndCompute(a, None)
kb, db = s.detectAndCompute(b, None)
m = cv2.BFMatcher().knnMatch(db, da, k=2)
good = [x for x, y in m if x.distance < 0.7 * y.distance]
src = np.float32([kb[g.queryIdx].pt for g in good])
dst = np.float32([ka[g.trainIdx].pt for g in good])
M, inl = cv2.estimateAffinePartial2D(dst, src, method=cv2.RANSAC, ransacReprojThreshold=4)
# composite px -> still px; composite px = (dp - o) * 2
sc = float(np.hypot(M[0, 0], M[1, 0]))
res = {"scale_px_per_dp": sc * 2, "M": M.tolist(), "origin": o, "inliers": int(inl.sum()), "matches": len(good)}
print(json.dumps(res))
C.WORK.mkdir(parents=True, exist_ok=True)
(C.WORK / f"loc-{pathlib.Path(still).stem}.json").write_text(json.dumps(res))
