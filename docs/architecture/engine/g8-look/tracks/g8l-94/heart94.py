"""G8L-94 lot 3: props on the heart's lawn (land84's blocked `spot heart`), so the lawn between the square and the
rampart stops reading as the largest even green. land84's chain needs work folders that are gone, so this starts from
the shipped land: one crop of level 12's land (SPOT, its own context) to OpenAI (gpt-image-2.6-sunburst, oai.py, this
task's ledger), registered by an integer shift, and the props laid where the edit differs from its input inside HEART,
on every level 4 to 12 whose land under each prop is still level 12's lawn (a prop over other paint that level is
left out), its colour fitted on a ring round it (land84's paste).

    ~/.cache/g8l80/py/run heart94.py paint <c>
    ~/.cache/g8l80/py/run heart94.py try <c>     # level 12 with the props, and the mask, for the eye
    ~/.cache/g8l80/py/run heart94.py apply <c>
"""
import json, pathlib, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402

GROUND = ROOT / "content/village/paint/ground"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-94"
AREA, K = (-638, -230), 2
SPOT = (-200, 220, 400, 240)  # dp x, y, w, h (land84's)
SIZE = (1536, 928)
HEART = [(-160, 300), (-60, 290), (24, 330), (110, 300), (160, 330), (140, 380), (24, 420), (-120, 360)]  # land84's
THRESH, FEATHER, SAME, MIN_PX = 40, 2, 10, 600  # summed RGB diff after a 1.5 dp blur; feather dp; mean diff for "same lawn";
# smallest kept patch (land px)

PROMPT = (
    "Image 1 is the heart of a small walled town seen from above at an angle: a round paved square with a star, "
    "paved streets leaving it, and a patch of lawn below the square, between the two lower streets. The town's "
    "rampart stands over the lower part of that lawn, so only the band of lawn just below the square's rim is seen. "
    "In that band, close under the square's lower rim, the townsfolk have set a few small low things, each with a "
    "short soft shadow toward the lower right: a plain wooden bench facing the square, a long low stone water trough "
    "with dark water, a small stack of split logs, and a few worn bare patches and darker tufts in the grass round "
    "them where people walk. Each is small, plain and low, about the width of a street, simpler than any building. "
    "Every street, the square, the star, the beaten path and the grass elsewhere stay as they are. Plain wood and "
    "stone only. No person, no animal, no flag, no banner, no sign, no text, no emblem. Same camera, scale, framing "
    "and soft light from the upper left; the same muted, low-contrast palette; hand-painted gouache in the manner of "
    "a Franco-Belgian comic background, seen from above at an angle (isometric), everything small and far away.")


def px(p):
    return (p[0] - AREA[0]) * K, (p[1] - AREA[1]) * K


def box():
    x, y, w, h = SPOT
    (x0, y0), (x1, y1) = px((x, y)), px((x + w, y + h))
    return slice(y0, y1), slice(x0, x1)


def land(n):
    return np.asarray(Image.open(GROUND / f"land-l{n:02d}.webp").convert("RGBA"), float)


def heart():
    im = Image.new("L", Image.open(GROUND / "land-l12.webp").size, 0)
    ImageDraw.Draw(im).polygon([px(p) for p in HEART], fill=255)
    return np.asarray(im) > 127


def paint(c):
    WORK.mkdir(parents=True, exist_ok=True)
    ys, xs = box()
    ref = land(12)[ys, xs, :3].astype(np.uint8)
    Image.fromarray(ref).save(WORK / "heart_hint.png")
    Image.fromarray(ref).resize(SIZE, Image.LANCZOS).save(WORK / "heart_in.png")
    print(json.dumps(oai.call(WORK / f"heart_c{c}.png", PROMPT, [WORK / "heart_in.png"], f"{SIZE[0]}x{SIZE[1]}",
                              "high", "medium"))[:300])


def edit(c):
    """The candidate at land px, registered on its input by the best integer shift within 8 px."""
    ref = np.asarray(Image.open(WORK / "heart_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    e = np.asarray(Image.open(WORK / f"heart_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    best = min(((np.median(np.abs(np.roll(e, (dy, dx), (0, 1)) - ref).sum(-1)[16:-16, 16:-16]), dx, dy)
                for dx in range(-8, 9) for dy in range(-8, 9)))
    print("shift", best[1:], "median diff", best[0])
    return np.roll(e, (best[2], best[1]), (0, 1)), ref


def props(c):
    """Bool land-px mask of the painted props (changed inside HEART), and the full-size edit."""
    e, ref = edit(c)
    ys, xs = box()
    d = nd.gaussian_filter(np.abs(e - ref).sum(-1), 1.5 * K) > THRESH
    d = nd.binary_closing(nd.binary_opening(d, iterations=K), iterations=3 * K)
    H, W = land(12).shape[:2]
    m = np.zeros((H, W), bool)
    m[ys, xs] = d
    m &= nd.binary_erosion(heart(), iterations=2 * K)
    lab, k = nd.label(m)
    sizes = nd.sum(m, lab, range(1, k + 1))
    m = np.isin(lab, [i + 1 for i, a in enumerate(sizes) if a >= MIN_PX])  # stray tufts out
    full = np.zeros((H, W, 3))
    full[ys, xs] = e
    return m, full


def lay(L, m, full, L12):
    """The props on one level's land: each prop only where that level's land under it is level 12's (SAME)."""
    lab, k = nd.label(nd.binary_dilation(m, iterations=3 * K))
    keep = np.zeros_like(m)
    for i in range(1, k + 1):
        zone = lab == i
        if np.abs(L[zone, :3] - L12[zone, :3]).sum(-1).mean() < SAME:
            keep |= zone & m
    if not keep.any():
        return L, 0
    ring = nd.binary_dilation(keep, iterations=8 * K) & ~nd.binary_dilation(keep, iterations=2 * K)
    fit = full + (L[ring, :3].mean(0) - full[ring].mean(0))[None, None, :] * 0.8
    s = np.clip(nd.gaussian_filter(nd.binary_dilation(keep, iterations=FEATHER * K // 2).astype(float),
                                   FEATHER * K / 2), 0, 1)[..., None]
    out = L.copy()
    out[..., :3] = L[..., :3] * (1 - s) + fit * s
    return out, int(nd.label(keep)[1])


def save(n, L):
    al = L[..., 3:4]
    o = np.dstack([np.where(al > 0, np.clip(L[..., :3], 0, 255), 0), al]).astype(np.uint8)
    Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)


def try_(c):
    m, full = props(c)
    L12 = land(12)
    out, k = lay(L12, m, full, L12)
    ys, xs = box()
    a = L12[ys, xs, :3]
    b = out[ys, xs, :3].copy()
    b2 = b.copy()
    b2[m[ys, xs]] = b2[m[ys, xs]] * 0.5 + np.array([255, 0, 255]) * 0.5
    Image.fromarray(np.clip(np.vstack([np.hstack([a, b]), np.hstack([b2, full[ys, xs]])]), 0, 255).astype(np.uint8)
                    ).save(WORK / f"heart_c{c}_cmp.jpg", quality=88)
    print(k, "props", WORK / f"heart_c{c}_cmp.jpg")


def apply(c):
    m, full = props(c)
    L12 = land(12)
    for n in range(4, 13):
        out, k = lay(land(n), m, full, L12)
        if k:
            save(n, out)
        print(n, k, "props", flush=True)
    p = GROUND / "provenance.json"
    prov = json.loads(p.read_text())
    for n in range(4, 13):
        key = next((k for k in prov if k.endswith(f"land-l{n:02d}.webp")), None)
        if key:
            prov[key]["how"] = prov[key].get("how", "") + (
                f" G8L-94: props on the heart's lawn (bench, trough, log stack, worn patches) by {oai.MODEL} on level "
                f"12's land (docs/architecture/engine/g8-look/tracks/g8l-94/heart94.py, candidate c{c}), laid where "
                f"the edit differs from its input inside HEART, each only where the level's land under it is level "
                f"12's, colour fitted on a ring, {FEATHER} dp feather.")
    p.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, c = sys.argv[1], int(sys.argv[2])
    {"paint": paint, "try": try_, "apply": apply}[cmd](c)
