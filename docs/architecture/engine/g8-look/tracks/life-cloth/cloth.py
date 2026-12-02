"""Cloth flip-book (life lot, 2026-12-02): the keep's pennant at level 12 moves in the wind on the `flame` particle's
4 x 2 sheet, as the fountain jets do. No model call.

The cloth is cut from its painting by colour (mask.py), then sheared row by row with its hoist (top) edge fixed:
dx(y) = A * ((y - y0) / h) ** 1.5 * sin(phase) for phases 0, 90, 180, 270, A = 10 px, plus a 3 px ripple running
down it. Pose 0 is the painting exactly. Cells p0 p0 p1 p1 p2 p2 p3 p3, square (320 px), centred on the cloth; the hand
point is the cell centre plus 0.4 of the cell below it (FLAME_LIFT).

Tried and dropped in the same lot: the great fire's two sun standards (A = 4 px outward only, the painting left under
them). At 4 px (0.6 dp) the motion did not read even at zoom 3, and a larger swing shows the unerased cloth beneath.

    $U cloth.py          # the sheets and the mask (WORK); reads keep.{jour,nuit}.webp WITH its pennant (ff06af90a)
    $U cloth.py erase    # once, after: the pennant out of keep.{jour,nuit}.webp, the flip-book draws it
"""
import json, math, pathlib, sys, numpy as np
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
WORK = pathlib.Path.home() / '.cache/bati-art-loop/iso/life-cloth'
from mask import mask, R
OUT = R + 'assets/images/village/iso/effects/'
LIFT = 0.4

def shift_rows(layer, dx):
    """layer HxWx4 premultiplied float; dx per row (px, sub-pixel): out(x) = in(x - dx)."""
    H, W, _ = layer.shape
    out = np.zeros_like(layer)
    xs = np.arange(W, dtype=float)
    for y in range(H):
        if not layer[y, :, 3].any(): continue
        src = xs - dx[y]
        for c in range(4):
            out[y, :, c] = np.interp(src, xs, layer[y, :, c], left=0, right=0)
    return out

def poses(img, m, A, sign, ripple):
    a = img.astype(float) / 255
    lay = np.zeros_like(a); lay[m] = a[m]; lay[..., :3] *= lay[..., 3:4]
    ys = np.nonzero(m)[0]; y0, y1 = ys.min(), ys.max(); h = y1 - y0
    u = np.clip((np.arange(img.shape[0]) - y0) / h, 0, 1)
    res = []
    for k in range(4):
        ph = k * math.pi / 2
        # a full sine, a ripple running down the cloth, pose 0 the painting
        dx = A * u ** 1.5 * math.sin(ph) + ripple * u * (np.sin(2 * math.pi * u * 1.5 - ph) - np.sin(2 * math.pi * u * 1.5))
        p = shift_rows(lay, dx)
        rgb = np.where(p[..., 3:4] > 1e-4, p[..., :3] / np.maximum(p[..., 3:4], 1e-4), 0)
        res.append(np.clip(np.dstack([rgb, p[..., 3:4]]) * 255 + 0.5, 0, 255).astype(np.uint8))
    return res

def sheet(posed, centre, C, order):
    cx, cy = centre
    S = Image.new('RGBA', (4 * C, 2 * C), (0, 0, 0, 0))
    for i, k in enumerate(order):
        cell = Image.fromarray(posed[k]).crop((cx - C // 2, cy - C // 2, cx + C // 2, cy + C // 2))
        S.paste(cell, ((i % 4) * C, (i // 4) * C))
    return S

JOBS = [  # name, day path, night path, box, trim, cell, amplitude, outward sign, ripple, order
    ('cloth_keep', 'content/village/buildings/keep/keep.jour.webp', 'content/village/buildings/keep/keep.nuit.webp', (465, 320, 570, 650), 2, 320, 10, 0, 3, [0, 0, 1, 1, 2, 2, 3, 3]),
]
def erase_keep():
    """The keep's sprite without its pennant (its flip-book draws it): alpha 0 under the mask. Run once, after the sheets."""
    m = np.load(WORK / 'mask_cloth_keep.npy')
    for light in ('jour', 'nuit'):
        p = R + f'content/village/buildings/keep/keep.{light}.webp'
        a = np.array(Image.open(p).convert('RGBA')); a[m] = 0
        Image.fromarray(a).save(p, quality=90, method=6)

if __name__ == '__main__' and sys.argv[1:] == ['erase']:
    erase_keep(); sys.exit()
if __name__ == '__main__':
    points = {}
    for name, dayp, nightp, box, trim, C, A, sign, rip, order in JOBS:
        img, m = mask(dayp, box, trim)
        ys, xs = np.nonzero(m)
        centre = (int(round((xs.min() + xs.max()) / 2)), int(round((ys.min() + ys.max()) / 2)))
        for light, p in (('', dayp), ('_night', nightp)):
            src = np.array(Image.open(R + p).convert('RGBA'))
            sheet(poses(src, m, A, sign, rip), centre, C, order).save(OUT + f'{name}{light}.webp', lossless=False, quality=90, method=6)
        points[name] = [centre[0], centre[1] + round(LIFT * C)]
        WORK.mkdir(parents=True, exist_ok=True); np.save(WORK / f'mask_{name}.npy', m)
        print(name, 'centre', centre, 'hand', points[name], 'mask', int(m.sum()))
    print(json.dumps(points))
