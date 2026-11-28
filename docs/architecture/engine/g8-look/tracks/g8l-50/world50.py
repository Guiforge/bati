"""G8L-50: the land around the island as one countryside per era. Levels 4 to 12 share ONE set of world tiles (the
.t9-12 sources become copies of the .t4-8 ones, so the countryside no longer swaps at 8 -> 9), and levels 1 to 3 keep
theirs. In each set, the ring that any island of the era can leave visible (the union of the era's island alphas,
widened, minus what every island of the era covers) is repainted in context by OpenAI gpt-image-2.6-sunburst: the
input is the era's world tiles (rows 1 and 2, 1 px per dp) with that ring blanked to a soft fill and the stream's
course drawn through it, so the model continues the fields (4 to 12) or the woodland floor (1 to 3) under and around
the island instead of the flat haze, ghost rim and tree-blob stain the old ring carried. Pasted back (ECC affine, colour
fitted to the tiles over the unblanked world) only inside the ring, feathered.

    $U world50.py prep <era>          # era 1 (levels 1-3) or 4 (levels 4-12): WORK/wNN_in.png, ring, hint
    $U world50.py paint <era> <c>     # one call, ledger.jsonl here, cap 4 $
    $U world50.py cut <era> <c>       # assets/images/village/iso/sol/terrain_{10..22}[.t4-8], .t9-12 copies
"""
import json, pathlib, shutil, sys, time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50"
SOL = ROOT / "assets/images/village/iso/sol"
GROUND = ROOT / "content/village/paint/ground"
BOX = (-930, -852, 1771, 1997)
SEND = (1776, 2000)
TILE_DP = (591, 999)
TILES = {"terrain_10": (-930, -852), "terrain_11": (-340, -852), "terrain_12": (250, -852),
         "terrain_20": (-930, 146), "terrain_21": (-340, 146), "terrain_22": (250, 146)}
AREA = (-638, -230, 1156, 748)
ERA = {1: ("", range(1, 4)), 4: (".t4-8", range(4, 13))}
WIDEN = 70  # dp beyond the widest island of the era
FEATHER = 16  # dp
SESSION, CAP = "g8l-50", 4.00
LEDGER = HERE / "ledger.jsonl"

PROMPT_FIELDS = (
    "Image 1 is the countryside around a village seen from above at an angle (an isometric view, the top of the picture "
    "is farther away), one hand-painted gouache illustration in the manner of a Franco-Belgian comic background. A "
    "band in the middle has been blanked to a soft blur, with a stream drawn across it. Paint that blank band so it "
    "joins the painting around it seamlessly: continue the patchwork of calm hedged fields of the rest of the picture "
    "right into it, in muted ochre, olive and khaki with soft furrows, each field edged by a low dark green hedgerow, "
    "rough meadow between some of them, and the stream keeping exactly its course across the band with narrow earth "
    "banks and a few reeds. The middle of the blank band will be covered later, so simply carry the fields on "
    "through it. Keep everything outside the band exactly as it is. Same camera, framing, scale and light from the upper "
    "left; the same low contrast and hazy, desaturated palette as the fields around. No island, no stone rim, no "
    "building, no tree, no person, no animal, no road, no text, no dark border.")

PROMPT_WOOD = (
    "Image 1 is the floor of a wood around a village clearing seen from above at an angle (an isometric view, the top "
    "of the picture is farther away), one hand-painted gouache illustration in the manner of a Franco-Belgian comic "
    "background. A band in the middle has been blanked to a soft blur, with a stream drawn across it. Paint that blank "
    "band so it joins the painting around it seamlessly: continue the woodland floor of the rest of the picture, darker "
    "mossy patches of moss, fern and fallen leaves in deep olive and umber with soft edges, and paler rough grassy "
    "glades in muted khaki between them, and the stream keeping exactly its course across the band with its banks. The "
    "middle of the blank band will be covered later, so simply carry the ground on through it. Keep everything outside "
    "the band exactly as it is. Same camera, framing, scale and light from the upper left; the same low contrast and "
    "hazy, desaturated palette. No tree, no trunk, no canopy, no outline, no island, no stone rim, no building, no "
    "person, no animal, no road, no text, no dark border.")


def wh():
    return BOX[2], BOX[3]


def mosaic(variant):
    """The era's six source tiles as one image over BOX at 1 px per dp."""
    W, H = wh()
    out = np.zeros((H, W, 3))
    for t, (tx, ty) in TILES.items():
        img = Image.open(SOL / f"{t}{variant}.webp").convert("RGB").resize(TILE_DP, Image.LANCZOS)
        x0, y0 = tx - BOX[0], ty - BOX[1]
        w, h = min(TILE_DP[0], W - x0), min(TILE_DP[1], H - y0)
        out[y0 : y0 + h, x0 : x0 + w] = np.asarray(img, float)[:h, :w]
    return out


def land(n, channel="A"):
    """A level's land alpha (0..1) over BOX at 1 px per dp."""
    W, H = wh()
    L = np.asarray(Image.open(GROUND / f"land-l{n:02d}.webp").convert("RGBA").resize((AREA[2], AREA[3]), Image.BOX), float)
    out = np.zeros((H, W, 4))
    x0, y0 = AREA[0] - BOX[0], AREA[1] - BOX[1]
    out[y0 : y0 + AREA[3], x0 : x0 + AREA[2]] = L
    return out


def ring(era, blank=False):
    """What the paste may change; with blank, what the input blanks (the whole widened union, so the model sees no old
    island art under it)."""
    _, levels = ERA[era]
    al = [land(n)[..., 3] > 127 for n in levels]
    union, inter = np.logical_or.reduce(al), np.logical_and.reduce(al)
    r = nd.distance_transform_edt(~union) <= WIDEN
    if not blank:
        r &= ~nd.binary_erosion(inter, iterations=12)
    if era == 1:
        # the old foreground box of levels 1 and 3 (its tree-blob stain shows at 2)
        x, y, w, h = -200, 310, 450, 230
        r[y - BOX[1] : y - BOX[1] + h, x - BOX[0] : x - BOX[0] + w] = True
    return r


def stream_course(era):
    """The stream's painted pixels and their alpha, from the era's widest land (the stream crosses every island)."""
    n = 12
    L = land(n)
    m = np.asarray(Image.open(WORK / f"flat/f{n}.stream.png").convert("L").resize((AREA[2], AREA[3]), Image.BOX)) > 127
    s = np.zeros(L.shape[:2], bool)
    x0, y0 = AREA[0] - BOX[0], AREA[1] - BOX[1]
    s[y0 : y0 + AREA[3], x0 : x0 + AREA[2]] = nd.binary_dilation(m, iterations=3)
    return L[..., :3], s


def prep(era):
    variant, _ = ERA[era]
    src = mosaic(variant)
    r = ring(era, blank=True)
    keep = (~r).astype(float)
    fill = src.reshape(-1, 3)[keep.ravel() > 0].mean(0) * np.ones_like(src)
    for sig in (240, 120, 40):  # far from the edge the wide blurs speak, near it the narrow one
        den = nd.gaussian_filter(keep, sig)[..., None]
        f = nd.gaussian_filter(src * keep[..., None], (sig, sig, 0)) / np.maximum(den, 1e-6)
        t = np.clip(den / 0.1, 0, 1)
        fill = f * t + fill * (1 - t)
    soft = nd.gaussian_filter(r.astype(float), 3)[..., None]
    hint = src * (1 - soft) + fill * soft
    rgb, s = stream_course(era)
    s &= r
    hint[s] = rgb[s]
    Image.fromarray(np.clip(hint, 0, 255).astype(np.uint8)).save(WORK / f"w{era:02d}_hint.png")
    Image.fromarray(np.clip(hint, 0, 255).astype(np.uint8)).resize(SEND, Image.LANCZOS).save(WORK / f"w{era:02d}_in.png")
    Image.fromarray((r * 255).astype(np.uint8)).save(WORK / f"w{era:02d}_ring.png")
    print("prep", era, "ring share", round(float(r.mean()), 3))


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def paint(era, c):
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai
    oai.SESSION, oai.LEDGER, oai.PROV, oai.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", CAP
    out = WORK / f"w{era:02d}_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    t = time.time()
    oai.call(out, PROMPT_WOOD if era == 1 else PROMPT_FIELDS, [WORK / f"w{era:02d}_in.png"], f"{SEND[0]}x{SEND[1]}",
             "high", "low")
    print(json.dumps({"era": era, "c": c, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def register(era, c):
    import cv2
    W, H = wh()
    ref = np.asarray(Image.open(WORK / f"w{era:02d}_hint.png").convert("L"), np.float32)
    cand = np.asarray(Image.open(WORK / f"w{era:02d}_c{c}.png").convert("RGB").resize((W, H), Image.LANCZOS), np.float32)
    g = lambda a: cv2.GaussianBlur(a, (0, 0), 3)
    m = np.eye(2, 3, dtype=np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6)
    _, m = cv2.findTransformECC(g(ref), g(cv2.cvtColor(cand, cv2.COLOR_RGB2GRAY)), m, cv2.MOTION_AFFINE, crit, None, 5)
    print("register", np.round(m, 4).tolist())
    return cv2.warpAffine(cand, m, (W, H), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)


def cut(era, c):
    variant, _ = ERA[era]
    src = mosaic(variant)
    r = ring(era)
    cand = register(era, c).astype(float)
    fit = nd.binary_erosion(~ring(era, blank=True), iterations=30)
    out = np.empty_like(cand)
    for ch in range(3):  # mean and spread over the world kept, so the ring takes the tiles' colours
        out[..., ch] = src[fit][:, ch].mean() + (cand[..., ch] - cand[fit][:, ch].mean()) * src[fit][:, ch].std() / cand[fit][:, ch].std()
    # a smooth correction toward the tiles just outside the ring, so the seam carries no step
    rim = nd.binary_dilation(r, iterations=40) & ~r
    w = rim.astype(float)
    off = nd.gaussian_filter((src - out) * w[..., None], (60, 60, 0)) / np.maximum(nd.gaussian_filter(w, 60), 1e-3)[..., None]
    out += off
    S = np.clip(nd.gaussian_filter(nd.binary_erosion(r, iterations=FEATHER).astype(float), FEATHER / 2), 0, 1)
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(WORK / f"w{era:02d}_c{c}.fit.png")
    bx, by, bw, bh = BOX
    for t, (tx, ty) in TILES.items():
        img = np.asarray(Image.open(SOL / f"{t}{variant}.webp").convert("RGB"), float)
        th, tw = img.shape[:2]
        py, px = np.mgrid[0:th, 0:tw]
        dx, dy = tx + (px + 0.5) * TILE_DP[0] / tw, ty + (py + 0.5) * TILE_DP[1] / th
        i = np.clip((dy - by).astype(int), 0, bh - 1)
        j = np.clip((dx - bx).astype(int), 0, bw - 1)
        a = S[i, j][..., None]
        o = nd.gaussian_filter(out, (0.6, 0.6, 0))[i, j]
        img = img * (1 - a) + o * a
        Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(SOL / f"{t}{variant}.webp", "WEBP", quality=86, method=6)
        print("wrote", f"{t}{variant}.webp")
    led = ROOT / "scripts/provenance.json"
    prov = json.loads(led.read_text())
    tag = "; G8L-50 (docs/architecture/engine/g8-look/tracks/g8l-50/world50.py)"
    for t in TILES:
        key = f"assets/images/village/iso/sol/{t}{variant}.webp"
        prov[key]["how"] = prov[key]["how"].split(tag)[0] + (
            f"{tag}: the ring any island of levels {min(ERA[era][1])} to {max(ERA[era][1])} can leave visible repainted in "
            f"context by OpenAI gpt-image-2.6-sunburst (candidate {c}, quality high, complexity low, prompt in world50.py), "
            "registered back, fitted to the tiles' colours, blended inside the ring feathered 16 dp, WebP q86")
        if "G8L-50" not in prov[key]["model"]:
            prov[key]["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-50)"
    if era == 4:
        for f in sorted(SOL.glob("terrain_??.t4-8.webp")):
            dst = SOL / f.name.replace(".t4-8.", ".t9-12.")
            shutil.copyfile(f, dst)
            k4, k9 = f"assets/images/village/iso/sol/{f.name}", f"assets/images/village/iso/sol/{dst.name}"
            prov[k9] = {**prov[k4], "how": "G8L-50: a copy of " + f.name + " (levels 4 to 12 share one countryside); " + prov[k4]["how"]}
            print("copied", dst.name)
    led.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, era = sys.argv[1], int(sys.argv[2])
    {"prep": lambda: prep(era), "paint": lambda: paint(era, int(sys.argv[3])),
     "cut": lambda: cut(era, int(sys.argv[3]))}[cmd]()
