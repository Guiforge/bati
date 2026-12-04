"""G8L-94 lot 4: the tournament ground repainted at size. land92's tourney step lays G8L-84's painted list (a x1.3
resample of a small edit) on level 8's land at 9 to 12: soft at one pinch, with a thin yellow-green rim on the rails and
bales. One square crop round the list on the shipped level 9 land (SPOT) goes to OpenAI (gpt-image-2.6-sunburst, oai.py,
this task's ledger) at about 3.7x its land size, so the downscale back is sharp; it is registered by an integer shift and
laid only where level 9's land differs from level 8's (the painted things, their shadows and worn edges, grown GROW dp),
on every level 9 to 12 whose land there is still level 9's, colour fitted on a ring of grass round it.

    ~/.cache/g8l80/py/run tour94.py paint <c>
    ~/.cache/g8l80/py/run tour94.py try <c>
    ~/.cache/g8l80/py/run tour94.py apply <c>
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402
import heart94 as H  # noqa: E402  (land io, save, paste)

WORK = H.WORK
SPOT = (180, -30, 150, 150)  # dp x, y, w, h: the list, its pavilions, bales, stand, rack and pennants
SIDE = 1104  # model px (300 land px x 3.68)
GROW, THRESH = 3, 30  # dp grown round the things; summed RGB diff 9 vs 8

PROMPT = (
    "Image 1 is a small tournament ground on a meadow outside a walled town, seen from above at an angle (isometric), "
    "with a soft, blurry, enlarged look. Repaint it SHARP and finely detailed at this size, keeping every thing exactly "
    "where it is, with the same size, shape, colours and layout: the long fenced tilting list running diagonally with "
    "its trodden pale ochre sand, its two low rails of dark weathered wood with crisp thin posts and the tilt barrier "
    "down the middle; the two low square pavilions at its upper end, one faded madder red and one warm cream; the "
    "cream pavilion at its lower right corner; the golden straw hay bales with tied cords and dark shaded sides; the "
    "wooden bench stand; the weapon rack; the row of thin wooden poles with small plain pennants in faded red, ochre and "
    "slate blue. Every edge is a thin broken dark-brown ink line; wood is brown and grey, straw is warm gold, grass "
    "round them is the same muted dark green as now, with no pale or yellow-green outline round any rail, bale or "
    "tent. Plain cloth only, aucun animal ni emblème, tissu uni: no crest, no animal, no emblem, no badge, no stripe, no "
    "sign, no text. No person, no horse. The grass, the stream, the stones and everything outside the tournament ground "
    "stay as they are; flat magenta stays flat magenta. Hand-painted gouache in the manner of a Franco-Belgian comic "
    "background, soft light from the upper left, muted low-contrast palette.")


def box():
    x, y, w, h = SPOT
    (x0, y0), (x1, y1) = H.px((x, y)), H.px((x + w, y + h))
    return slice(y0, y1), slice(x0, x1)


def hint():
    ys, xs = box()
    L = H.land(9)[ys, xs]
    a = L[..., 3:4] / 255
    return L[..., :3] * a + np.array([255, 0, 255]) * (1 - a)


def paint(c):
    WORK.mkdir(parents=True, exist_ok=True)
    ref = hint().astype(np.uint8)
    Image.fromarray(ref).save(WORK / "tour_hint.png")
    Image.fromarray(ref).resize((SIDE, SIDE), Image.LANCZOS).save(WORK / "tour_in.png")
    print(json.dumps(oai.call(WORK / f"tour_c{c}.png", PROMPT, [WORK / "tour_in.png"], f"{SIDE}x{SIDE}",
                              "high", "medium"))[:300])


def edit(c):
    ref = np.asarray(Image.open(WORK / "tour_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    e = np.asarray(Image.open(WORK / f"tour_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    best = min(((np.median(np.abs(np.roll(e, (dy, dx), (0, 1)) - ref).sum(-1)[8:-8, 8:-8]), dx, dy)
                for dx in range(-6, 7) for dy in range(-6, 7)))
    print("shift", best[1:], "median diff", best[0])
    return np.roll(e, (best[2], best[1]), (0, 1))


def things():
    """Bool land-px mask: where level 9's land differs from level 8's inside SPOT, grown GROW dp, opaque only."""
    L9, L8 = H.land(9), H.land(8)
    ys, xs = box()
    d = nd.gaussian_filter(np.abs(L9[..., :3] - L8[..., :3]).sum(-1), 0.7) > THRESH
    m = np.zeros(d.shape, bool)
    m[ys, xs] = d[ys, xs]
    m = nd.binary_dilation(nd.binary_opening(m, iterations=1), iterations=int(GROW * H.K))
    inside = np.zeros_like(m)
    inside[ys, xs] = True
    return m & nd.binary_erosion(inside, iterations=4) & (L9[..., 3] > 250)


def full_edit(c):
    ys, xs = box()
    L9 = H.land(9)
    f = np.zeros(L9.shape[:2] + (3,))
    f[ys, xs] = edit(c)
    m = things()
    return f * (L9[m, :3].mean(0) / f[m].mean(0))[None, None, :]  # the things' mean colour kept (land92's TOUR_SAND)


def try_(c):
    m, f, L9 = things(), full_edit(c), H.land(9)
    out, k = H.lay(L9, m, f, L9)
    ys, xs = box()
    a, b = hint(), out[ys, xs, :3]
    mm = b.copy()
    mm[m[ys, xs]] = mm[m[ys, xs]] * 0.5 + np.array([255, 0, 255]) * 0.5
    big = lambda x: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).resize(  # noqa: E731
        (x.shape[1] * 2, x.shape[0] * 2), Image.LANCZOS))
    Image.fromarray(np.hstack([big(a), big(b), big(mm)])).save(WORK / f"tour_c{c}_cmp.jpg", quality=88)
    print(k, WORK / f"tour_c{c}_cmp.jpg")


def apply(c):
    m, f, L9 = things(), full_edit(c), H.land(9)
    for n in range(9, 13):
        out, k = H.lay(H.land(n), m, f, L9)
        if k:
            H.save(n, out)
        print(n, k, flush=True)
    p = H.GROUND / "provenance.json"
    prov = json.loads(p.read_text())
    for n in range(9, 13):
        key = next((k for k in prov if k.endswith(f"land-l{n:02d}.webp")), None)
        if key:
            prov[key]["how"] = prov[key].get("how", "") + (
                f" G8L-94: the tournament ground repainted at size by {oai.MODEL} from level 9's land "
                f"(docs/architecture/engine/g8-look/tracks/g8l-94/tour94.py, candidate c{c}, {SIDE} px for "
                f"{SPOT[2]} dp), laid where level 9's land differs from level 8's grown {GROW} dp, colour fitted on a "
                f"ring, {H.FEATHER} dp feather.")
    p.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, c = sys.argv[1], int(sys.argv[2])
    {"paint": paint, "try": try_, "apply": apply}[cmd](c)
