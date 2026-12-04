"""G8L-94 lot 4b: the dressed flagstone streets (the avenue's two arms from 10, every heart street from 11) repainted
from a regular grid to irregular hand-laid flagstones. One crop of level 11's land (SPOT) to OpenAI
(gpt-image-2.6-sunburst, oai.py, this task's ledger) at 1.6x, registered by an integer shift, laid on the streets only:
STREETS10 (where 10's land differs from 9's, the round square left out) on 10 to 12, STREETS11 (11 against 10) on 11
and 12, grown GROW dp, and on each level only where its land is level 11's (pixel by pixel: the star square at 12
keeps its own paint), colour fitted on a ring.

    ~/.cache/g8l80/py/run flags94.py paint <c>
    ~/.cache/g8l80/py/run flags94.py try <c>
    ~/.cache/g8l80/py/run flags94.py apply <c>
"""
import json, pathlib, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402
import heart94 as H  # noqa: E402

WORK = H.WORK
CROP = (830, 640, 1790, 1280)  # land px (2 per dp)
SIZE = (1536, 1024)
SQUARE_C, SQUARE_R = (1312, 1040), 180  # land px: the round square, kept (its ring pattern is drawn on purpose)
GROW, THRESH, SAME = 3, 30, 24  # dp grown round the streets; diff that finds a street; blurred diff for "same land"

PROMPT = (
    "Image 1 is the heart of a small walled town seen from above at an angle (isometric): grass, a stream, a round "
    "paved square, and streets paved with flagstones. Repaint ONLY the paving of the straight streets as old "
    "hand-laid flagstones: irregular stones of different sizes and shapes, some long, some nearly square, a few "
    "cracked or with a chipped corner, laid in uneven staggered courses with dark narrow joints, warm grey and buff "
    "stone with a little variation from stone to stone, worn smooth in the middle of the street, moss and grass in some "
    "joints along the edges, and an uneven line of kerb stones at each edge. Each street keeps exactly its course, its "
    "width, its corners and its junctions. The round square with its concentric rings, the grass, the stream, the "
    "flowers and the stones stay exactly as they are. Same camera, scale and soft light from the upper left; the same "
    "muted, low-contrast palette; hand-painted gouache in the manner of a Franco-Belgian comic background, thin "
    "broken dark ink lines. No person, no object, no sign, no text.")


def sl():
    return slice(CROP[1], CROP[3]), slice(CROP[0], CROP[2])


def paint(c):
    WORK.mkdir(parents=True, exist_ok=True)
    ys, xs = sl()
    ref = H.land(11)[ys, xs, :3].astype(np.uint8)
    Image.fromarray(ref).save(WORK / "flags_hint.png")
    Image.fromarray(ref).resize(SIZE, Image.LANCZOS).save(WORK / "flags_in.png")
    print(json.dumps(oai.call(WORK / f"flags_c{c}.png", PROMPT, [WORK / "flags_in.png"], f"{SIZE[0]}x{SIZE[1]}",
                              "high", "medium"))[:300])


def streets():
    """(STREETS10, STREETS11) as land-px bools inside CROP, the round square out, grown GROW dp."""
    L9, L10, L11 = H.land(9), H.land(10), H.land(11)
    inside = np.zeros(L9.shape[:2], bool)
    ys, xs = sl()
    inside[ys, xs] = True
    inside = nd.binary_erosion(inside, iterations=6)
    sq = Image.new("L", (L9.shape[1], L9.shape[0]), 0)
    (x, y), r = SQUARE_C, SQUARE_R
    ImageDraw.Draw(sq).ellipse((x - r, y - r / 2, x + r, y + r / 2), fill=255)  # iso circle: half as tall
    sq = np.asarray(sq) > 127
    out = []
    for a, b in ((L9, L10), (L10, L11)):
        d = nd.binary_opening(nd.gaussian_filter(np.abs(a[..., :3] - b[..., :3]).sum(-1), 2) > THRESH, iterations=2)
        d &= inside & ~sq
        lab, k = nd.label(d)
        sizes = nd.sum(d, lab, range(1, k + 1))
        d = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 2000])
        out.append(nd.binary_dilation(d, iterations=GROW * H.K) & ~sq & (L11[..., 3] > 250))
    return out


def full_edit(c):
    ys, xs = sl()
    ref = np.asarray(Image.open(WORK / "flags_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    e = np.asarray(Image.open(WORK / f"flags_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    best = min(((np.median(np.abs(np.roll(e, (dy, dx), (0, 1)) - ref).sum(-1)[8:-8, 8:-8]), dx, dy)
                for dx in range(-6, 7) for dy in range(-6, 7)))
    print("shift", best[1:], "median diff", best[0])
    f = np.zeros(H.land(11).shape[:2] + (3,))
    f[ys, xs] = np.roll(e, (best[2], best[1]), (0, 1))
    return f


def lay(L, m, f, L11, guard=True):
    """f on L under m, only where L is level 11's land (blurred diff under SAME) when `guard`, ring-fitted, feathered.
    Level 12 lays it unguarded: its avenue arms were relit paler with the star (G8L-89), and a guard left them a
    regular grid beside irregular upper streets; the round square is out of the mask anyway."""
    same = nd.gaussian_filter(np.abs(L[..., :3] - L11[..., :3]).sum(-1), 3) < SAME if guard else np.ones(L.shape[:2], bool)
    m = m & same
    ring = nd.binary_dilation(m, iterations=6 * H.K) & ~nd.binary_dilation(m, iterations=2 * H.K) & same
    fit = f + (L[ring, :3].mean(0) - f[ring].mean(0))[None, None, :] * 0.8
    s = np.clip(nd.gaussian_filter(m.astype(float), H.K), 0, 1)[..., None] * (f.sum(-1) > 0)[..., None]
    out = L.copy()
    out[..., :3] = L[..., :3] * (1 - s) + fit * s
    return out, int(m.sum())


def masks():
    s10, s11 = streets()
    return {10: s10, 11: s10 | s11, 12: s10 | s11}


def try_(c):
    f, L11, ms = full_edit(c), H.land(11), masks()
    out, k = lay(L11, ms[11], f, L11)
    ys, xs = sl()
    mm = out[ys, xs, :3].copy()
    mm[ms[11][ys, xs]] = mm[ms[11][ys, xs]] * 0.5 + np.array([255, 0, 255]) * 0.5
    Image.fromarray(np.clip(np.vstack([np.hstack([L11[ys, xs, :3], out[ys, xs, :3]]),
                                       np.hstack([mm, f[ys, xs]])]), 0, 255).astype(np.uint8)
                    ).save(WORK / f"flags_c{c}_cmp.jpg", quality=88)
    print(k, WORK / f"flags_c{c}_cmp.jpg")


def apply(c):
    f, L11, ms = full_edit(c), H.land(11), masks()
    for n in (10, 11, 12):
        out, k = lay(H.land(n), ms[n], f, L11, n < 12)
        H.save(n, out)
        print(n, k, flush=True)
    p = H.GROUND / "provenance.json"
    prov = json.loads(p.read_text())
    for n in (10, 11, 12):
        key = next((k for k in prov if k.endswith(f"land-l{n:02d}.webp")), None)
        if key:
            prov[key]["how"] = prov[key].get("how", "") + (
                f" G8L-94: the flagstone streets (avenue from 10, heart streets from 11) repainted as irregular "
                f"hand-laid flagstones by {oai.MODEL} on level 11's land (docs/architecture/engine/g8-look/tracks/"
                f"g8l-94/flags94.py, candidate c{c}), laid on the streets grown {GROW} dp where the level's land is "
                f"level 11's, the round square kept, colour fitted on a ring.")
    p.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, c = sys.argv[1], int(sys.argv[2])
    {"paint": paint, "try": try_, "apply": apply}[cmd](c)
