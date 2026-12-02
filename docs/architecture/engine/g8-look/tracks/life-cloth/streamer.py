"""Streamers in the wind (fun lot, 2026-12-02): the swallowtail pennants flying from the archery range's mythic tower and
from the tent's mythic crown move on the `flame` particle's 4 x 2 sheet, as the keep's pennant does (cloth.py).

A streamer flies sideways from its pole, so the wave runs along x: each column is shifted up or down with its hoist
(the pole side, x0) fixed, dy(x) = A * ((x - x0) / w) ** 1.5 * sin(phase) plus a ripple running to the tails, for
phases 0, 90, 180, 270 (pose 0 the painting exactly). cloth.py's row shear does the work on the transposed picture.
The cloth is everything painted inside its box (its gold tails are no crimson, so mask.py's colour cut left them): the
box starts past the pole and the crown, whose paint stays in the sprite. Cells p0 p0 p1 p1 p2 p2 p3 p3, square, centred on the cloth; the hand point is the cell centre plus 0.4
of the cell below it (cloth.py LIFT). No model call.

    $U streamer.py          # the sheets and the masks (WORK); reads mythic.{jour,nuit}.webp WITH their streamers
    $U streamer.py erase    # once, after: the streamers out of mythic.{jour,nuit}.webp, the flip-books draw them
"""
import json, pathlib, sys, numpy as np
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from mask import R
from cloth import poses, sheet, WORK, OUT, LIFT

JOBS = [  # name, building, box (x0, y0, x1, y1: the pole and the crown outside), kept (the pole's paint in the box), cell, amplitude, ripple
    ('cloth_archery', 'archery_range', (176, 45, 510, 165), (176, 118, 194, 165), 384, 14, 4),
    ('cloth_tent', 'tent', (535, 60, 860, 205), None, 384, 14, 4),
]
day = lambda b: f'content/village/buildings/{b}/mythic.jour.webp'
night = lambda b: f'content/village/buildings/{b}/mythic.nuit.webp'


def erase():
    for name, b, *_ in JOBS:
        m = np.load(WORK / f'mask_{name}.npy')
        for p in (day(b), night(b)):
            a = np.array(Image.open(R + p).convert('RGBA')); a[m] = 0
            Image.fromarray(a).save(R + p, quality=90, method=6)


if __name__ == '__main__' and sys.argv[1:] == ['erase']:
    erase(); sys.exit()
if __name__ == '__main__':
    points = {}
    for name, b, (x0, y0, x1, y1), kept, C, A, rip in JOBS:
        m = np.zeros(Image.open(R + day(b)).size[::-1], bool); m[y0:y1, x0:x1] = True
        if kept: m[kept[1]:kept[3], kept[0]:kept[2]] = False
        m &= np.array(Image.open(R + day(b)).convert('RGBA'))[..., 3] > 0
        ys, xs = np.nonzero(m)
        centre = (int(round((xs.min() + xs.max()) / 2)), int(round((ys.min() + ys.max()) / 2)))
        for light, p in (('', day(b)), ('_night', night(b))):
            src = np.array(Image.open(R + p).convert('RGBA'))
            # transposed: cloth.py's rows are the streamer's columns, its hoist (top) the pole side
            posed = [q.transpose(1, 0, 2) for q in poses(src.transpose(1, 0, 2), m.T, A, 0, rip)]
            sheet(posed, centre, C, [0, 0, 1, 1, 2, 2, 3, 3]).save(OUT + f'{name}{light}.webp', lossless=False, quality=90, method=6)
        points[name] = [centre[0], centre[1] + round(LIFT * C)]
        WORK.mkdir(parents=True, exist_ok=True); np.save(WORK / f'mask_{name}.npy', m)
        print(name, 'centre', centre, 'hand', points[name], 'mask', int(m.sum()))
    print(json.dumps(points))
