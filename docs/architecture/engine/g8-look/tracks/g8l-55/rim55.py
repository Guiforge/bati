"""G8L-55: the island's front rim stops reading as a drawn border. G8L-47's paintings edge the island's lower sides
with a continuous chain of pale stones (levels 9 and 12 bottom left, a stone wall line at 2 and 3). One OpenAI
gpt-image-2.6-sunburst edit per target level repaints the lower part of its land with the stones broken up, sunk and
crossed by grass; the result is pasted only in a band inside the island's alpha edge (the front half), feathered,
and the same pixels go to every other level whose land was identical there (the chain of G8L-50: shared land stays
shared). The island's alpha is unchanged.

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U rim55.py prep <level>
    $U rim55.py paint <level> <c>
    $U rim55.py cut <level> <c>        # writes land-lNN for that level and every level sharing its rim
    $U rim55.py ghosts                 # after the cuts: the faint alpha off the island cleared on every level

Run with levels 12, 9, 6, 4, 3, 2 in that order (6 and 4 take the wider fade band).
"""
import json, pathlib, shutil, sys, time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import pave55 as P  # noqa: E402

ROOT = HERE.parents[5]
WORK = P.WORK
GROUND = P.GROUND
W, H = P.W, P.H
ROWS = 800  # the lower rows of the land (area px) each call sees
SEND = (2304, 800)
BAND = 44  # px (22 dp) inside the alpha edge
FEATHER = 6
OUTSIDE = np.array([122, 116, 80], float)  # the countryside's olive, behind the island in the input

PROMPT = (
    "Image 1 is the ground of a village on a low rise, seen from above at an angle (an isometric view), a hand-painted "
    "gouache illustration in the manner of a Franco-Belgian comic background; the flat olive around it is the "
    "countryside. Along its lower edges the grass is bordered by a continuous chain of pale stones, which reads like a "
    "drawn outline: break it up. Sink most of the stones into the earth so only a few mossy, half-buried ones remain, "
    "far apart; let tufts of grass, weeds and a few low bushes grow over the edge; the edge becomes an irregular, soft "
    "bank of earth and grass with gaps, darker earth showing in places. Keep everything else exactly as it is: the "
    "grass, the paths and cobbled streets, the garden plots, the stream, same camera, scale and soft light from the "
    "upper left, the same muted palette. No wall, no fence, no outline, no building, no person, no text.")


# levels 4 and 6: the edge is a hard scalloped line with a dark shadow round a saturated lawn; there the band is wider
# and the grass is faded into the countryside instead
FADE = {4, 6}
BAND_FADE = 60  # px (30 dp); 110 carried the repaint's pale strands of earth deep into the lawn of 7 to 12
PROMPT_FADE = (
    "Image 1 is the ground of a village on a low rise, seen from above at an angle (an isometric view), a hand-painted "
    "gouache illustration in the manner of a Franco-Belgian comic background; the flat olive around it is the "
    "countryside. Its lower edges end in a hard scalloped line with a dark shadow, the lawn inside a saturated green "
    "carpet: soften that edge. Over a wide band the grass becomes rougher, paler and less saturated, thins into "
    "irregular tufts, patches of bare earth and a few low bushes, and fades into the olive countryside, so there is no "
    "line and no shadow where the island ends. Keep everything else exactly as it is: the grass further in, the paths, "
    "the garden plots, the stream, same camera, scale and soft light from the upper left, the same muted palette. No "
    "wall, no fence, no stones in a row, no outline, no building, no person, no text.")


def land(n, orig=True):
    src = WORK / f"orig55/land-l{n:02d}.webp" if orig and (WORK / f"orig55/land-l{n:02d}.webp").exists() else GROUND / f"land-l{n:02d}.webp"
    return np.asarray(Image.open(src).convert("RGBA"), float)


def keep_origs():
    (WORK / "orig55").mkdir(exist_ok=True)
    (WORK / "rim0").mkdir(exist_ok=True)
    for n in range(1, 13):
        o = WORK / f"rim0/land-l{n:02d}.webp"
        if not o.exists():
            shutil.copyfile(GROUND / f"land-l{n:02d}.webp", o)


def rim0(n):
    """The land as it was before any rim cut (after paving)."""
    return np.asarray(Image.open(WORK / f"rim0/land-l{n:02d}.webp").convert("RGBA"), float)


def band_of(a, n):
    """The front rim band: inside the alpha, within BAND px of its edge, in the island's lower half."""
    inside = a > 127
    d = nd.distance_transform_edt(inside)
    m = inside & (d <= (BAND_FADE if n in FADE else BAND))
    ys = np.nonzero(inside)[0]
    m[: int((ys.min() + ys.max()) / 2)] = False
    return m


def prep(n):
    keep_origs()
    L = rim0(n)
    a = L[..., 3:4] / 255
    rgb = L[..., :3] * a + OUTSIDE * (1 - a)
    c = np.clip(rgb[H - ROWS :], 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"rim{n:02d}_hint.png")
    Image.fromarray(c).resize(SEND, Image.LANCZOS).save(WORK / f"rim{n:02d}_in.png")
    print("prep", n, "band px", int(band_of(L[..., 3], n).sum()))


def paint(n, c):
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai
    oai.SESSION, oai.LEDGER, oai.PROV, oai.CAP = P.SESSION, P.LEDGER, WORK / "provenance-calls.json", 50
    if P.spent() + 0.5 > P.CAP:
        sys.exit(f"cap: {P.spent():.3f} $ spent of {P.CAP} $")
    out = WORK / f"rim{n:02d}_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    t = time.time()
    oai.call(out, PROMPT_FADE if n in FADE else PROMPT, [WORK / f"rim{n:02d}_in.png"], f"{SEND[0]}x{SEND[1]}", "high", "low")
    print(json.dumps({"level": n, "c": c, "seconds": round(time.time() - t), "spent": round(P.spent(), 4)}))


def cut(n, c):
    ref = np.asarray(Image.open(WORK / f"rim{n:02d}_hint.png").convert("RGB"), float)
    cand = np.asarray(Image.open(WORK / f"rim{n:02d}_c{c}.png").convert("RGB").resize((W, ROWS), Image.LANCZOS), float)
    cand = P.register(ref, cand)
    T0 = rim0(n)
    m = np.zeros((H, W), bool)
    m[H - ROWS :] = band_of(T0[..., 3], n)[H - ROWS :]
    inner = nd.binary_erosion(m, iterations=FEATHER) | (~nd.binary_dilation(T0[..., 3] > 127, iterations=0) & m)
    S = np.clip(nd.gaussian_filter(inner.astype(float), FEATHER / 2), 0, 1) * m
    # the band reaches the alpha edge: no feather there, the edge itself is what is repainted
    edge = m & (nd.distance_transform_edt(T0[..., 3] > 127) <= FEATHER * 2)
    S[edge] = np.maximum(S[edge], 1)
    # colour: the repaint pulled to the old band's mean, so the rim keeps the land's value
    full = np.zeros((H, W, 3))
    full[H - ROWS :] = cand
    for ch in range(3):
        full[..., ch] += (T0[..., ch][m].mean() - full[..., ch][m].mean()) * 0.7
    tag = " G8L-55 (docs/architecture/engine/g8-look/tracks/g8l-55/rim55.py):"
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    for k in range(1, 13):
        Lk0, Lk = rim0(k), np.asarray(Image.open(GROUND / f"land-l{k:02d}.webp").convert("RGBA"), float)
        same = (np.abs(Lk0[..., :3] - T0[..., :3]).max(-1) < 6) & (Lk0[..., 3] > 250) & (T0[..., 3] > 127)
        # an alpha edge pixel counts as shared when both alphas agree
        same |= (np.abs(Lk0[..., 3] - T0[..., 3]) < 4) & (Lk0[..., 3] > 0) & edge
        # and only where that level's own edge is as near: an edge of level n lying inside level k's lawn stays as it was
        Sk = S * same * band_of(Lk0[..., 3], n)
        # the walked bands and the stream keep that level's own painting (a repaint redraws them a few px off)
        keep = nd.binary_dilation(P.band(k) | P.flat(k, "stream"), iterations=12)
        Sk *= 1 - nd.gaussian_filter(keep.astype(float), 3)
        if Sk.max() == 0:
            continue
        rgb = Lk[..., :3] * (1 - Sk[..., None]) + full * Sk[..., None]
        al = Lk[..., 3:4]
        o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(GROUND / f"land-l{k:02d}.webp", "WEBP", quality=90, method=6, exact=True)
        e = p[f"land-l{k:02d}.webp"]
        what = "the grass faded into the countryside" if n in FADE else "the stone chain sunk and crossed by grass"
        line = f" front rim from level {n}'s repaint (candidate {c}): {what};"
        head, _, rest = e["how"].partition(tag)
        if line not in rest:
            e["how"] = head + tag + rest + line
        if "G8L-55" not in e["model"]:
            e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-55)"
        print("rim", n, "->", k, "share", round(float((Sk > 0.01).mean()), 4))
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


def ghosts():
    """Every level: the faint bits of alpha lying more than 8 px off the island's body (a ghost ring of an older rim, the
    thin line round levels 4 to 6) are cleared; nothing within 8 px of the body moves."""
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    for k in range(1, 13):
        L = np.asarray(Image.open(GROUND / f"land-l{k:02d}.webp").convert("RGBA")).copy()
        far = nd.distance_transform_edt(L[..., 3] <= 200) > 8
        L[far] = 0
        Image.fromarray(L, "RGBA").save(GROUND / f"land-l{k:02d}.webp", "WEBP", quality=90, method=6, exact=True)
        e = p[f"land-l{k:02d}.webp"]
        line = " the faint alpha more than 8 px off the island cleared (rim55.py ghosts);"
        if line not in e["how"]:
            e["how"] += line
        print("ghosts", k, int(far.sum()))
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    {"prep": lambda: prep(int(a[1])), "paint": lambda: paint(int(a[1]), int(a[2])),
     "cut": lambda: cut(int(a[1]), int(a[2])), "ghosts": ghosts}[a[0]]()
