"""G8L-50: how much of the land changes at each level-up, in world space. For each consecutive pair, the share of the
land's pixels whose colour moves by more than THRESH (max over RGB, 0..255), split into inside the intended-change mask
and outside it. Input: the land alone (land-box.ts, FOREST=0: no tree, no building, no walker) of every level over the
same box at 1 px per dp, `<dir>/lNN-<day|night>.png`. The mask is the pair's change mask of chain50.py (island edge,
walked bands, new plots), moved to world space; for 3 -> 4 the countryside outside both islands is intended too (the
wood is cleared for fields). Shares are of the whole box.

    $U measure50.py <dir> [<dir> ...]     # prints a table, writes measures.json here
    $U measure50.py roads <orig> <ground>  # the road-in-corridor share per level, before and after
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50"
BOX = (-820, -460, 1560, 1160)
AREA = (-638, -230, 1156, 748)
THRESH = 10


def to_world(m_area):
    """An area mask (2 px per dp) over the box (1 px per dp)."""
    W, H = BOX[2], BOX[3]
    m = np.asarray(Image.fromarray(m_area.astype(np.uint8) * 255).resize((AREA[2], AREA[3]), Image.BOX)) > 0
    out = np.zeros((H, W), bool)
    x0, y0 = AREA[0] - BOX[0], AREA[1] - BOX[1]
    out[y0 : y0 + AREA[3], x0 : x0 + AREA[2]] = m
    return out


def island(n):
    a = np.asarray(Image.open(WORK / f"orig/land-l{n:02d}.webp").getchannel("A")) > 127
    return to_world(a)


def intended(n):
    m = to_world(np.asarray(Image.open(WORK / f"masks/m{n:02d}.png")) > 127)
    if n == 3:
        m |= ~nd.binary_erosion(island(3) & island(4), iterations=4)
    return m


def measure(d):
    out = {}
    for light in ("day", "night"):
        for n in range(1, 12):
            a = np.asarray(Image.open(d / f"l{n:02d}-{light}.png").convert("RGB"), np.int16)
            b = np.asarray(Image.open(d / f"l{n + 1:02d}-{light}.png").convert("RGB"), np.int16)
            ch = np.abs(a - b).max(-1) > THRESH
            m = intended(n)
            out[f"{n:02d}-{n + 1:02d} {light}"] = {"inside": round(float((ch & m).mean()), 4),
                                                   "outside": round(float((ch & ~m).mean()), 4),
                                                   "mask": round(float(m.mean()), 4)}
    return out


def roads(src):
    """G8L-47's corridor measure (land47.py measure, outside_band_share) on the land layers themselves: the share of
    road-coloured pixels (lighter than 90 % and warmer than half of the meadow) near the walked bands that lie more than
    1 dp outside them. src: a folder of land-lNN.webp."""
    sys.path.insert(0, str(HERE))
    import chain50 as C
    K = 2
    res = {}
    for n in range(1, 13):
        L = np.asarray(Image.open(pathlib.Path(src) / f"land-l{n:02d}.webp").convert("RGBA"), float)
        walk, stream = C.band(n), C.pgm(n, "stream")
        isl = (L[..., 3] > 250) & ~nd.binary_dilation(stream, iterations=3 * K)
        a = L[..., :3]
        lum, warm = a @ [0.299, 0.587, 0.114], a[..., 0] - a[..., 2]
        meadow = isl & ~nd.binary_dilation(walk, iterations=6 * K)
        road = (lum > np.percentile(lum[meadow], 90)) & (warm > np.percentile(warm[meadow], 50)) & isl
        rc = nd.binary_opening(road, iterations=2) & nd.binary_dilation(walk, iterations=6 * K)
        res[n] = round(float((rc & ~nd.binary_dilation(walk, iterations=K)).sum() / max(1, rc.sum())), 3)
    return res


if __name__ == "__main__" and sys.argv[1] == "roads":
    r = {d: roads(d) for d in sys.argv[2:]}
    print(json.dumps(r))
    mf = HERE / "measures.json"
    prev = json.loads(mf.read_text()) if mf.exists() else {}
    prev["roads_outside_band"] = {pathlib.Path(k).name: v for k, v in r.items()}
    mf.write_text(json.dumps(prev, indent=1, sort_keys=True) + "\n")
elif __name__ == "__main__":
    allm = {}
    for d in map(pathlib.Path, sys.argv[1:]):
        r = measure(d)
        allm[d.name] = r
        for k, v in r.items():
            print(f"{d.name:8} {k:15} outside {100 * v['outside']:5.2f} %  inside {100 * v['inside']:5.2f} %  (mask {100 * v['mask']:5.1f} %)")
    mf = HERE / "measures.json"
    prev = json.loads(mf.read_text()) if mf.exists() else {}
    prev.update(allm)
    mf.write_text(json.dumps(prev, indent=1, sort_keys=True) + "\n")
