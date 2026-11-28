"""G8L-55: the streets get paved as the village climbs. One OpenAI gpt-image-2.6-sunburst call repaints the heart of
level 12's land (the walked bands of the inner streets, and a round square around the campfire) as worn cobbles; that
one painting is then pasted, feathered, under level-gated masks drawn from the data (the walked bands of chain50.py's
flat masks), so every level that shows a paved street shows the same stones:

    level 8   the path from the gate junction down to the high road's bridge
    level 10  the main street, from the campfire square to the gate, and the paved cross's other arms (and 8's path)
    level 12  every inner street (paving and stones bands) and the round square with its inlaid ring

Levels 1 to 7 and 9 are untouched; 11 equals 10 there. Run after chain50.py day (it reads content/.../land-lNN.webp and
writes them back; the originals are kept in WORK/orig55 on the first run).

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U pave55.py prep           # WORK/pave_in.png
    $U pave55.py paint <c>      # one call, ledger.jsonl here
    $U pave55.py cut <c>        # land-l08 .. land-l12 rewritten, provenance
"""
import json, pathlib, shutil, sys, time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-55"
FLAT = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50/flat"
GROUND = ROOT / "content/village/paint/ground"
AREA = (-638, -230, 1156, 748)
K = 2
W, H = AREA[2] * K, AREA[3] * K
# the heart crop, area px (dp -228..332, 103..499)
CX, CY, CW, CH = 820, 666, 1120, 793
SEND = (1536, 1088)
SESSION, CAP = "g8l-55", 2.5
LEDGER = HERE / "ledger.jsonl"
FEATHER = 4  # px


def px(x, y):
    """Map dp to area px."""
    return (x - AREA[0]) * K, (y - AREA[1]) * K


def proj(gx, gy):
    return (gx - gy) * 24, (gx + gy) * 12


SQUARE_C = proj(12.5, 11.5)  # roadRank, the campfire
SQUARE_R = 2.6  # cells: wider than the campfire's yard, so a ring of paving shows round it
GATE = proj(19.5, 10.5)  # roadEnds' gate, the castle wall's gatehouse
BRIDGE = (-3, 456)  # dp, where the walked path meets the high road's bridge (read on the level 9 flat mask)


def flat(n, k):
    return np.asarray(Image.open(FLAT / f"f{n}.{k}.png").convert("L")) > 127


def band(n, kinds=("earth", "stones", "paving")):
    return np.logical_or.reduce([flat(n, k) for k in kinds])


def square():
    yy, xx = np.mgrid[0:H, 0:W]
    cx, cy = px(*SQUARE_C)
    a, b = SQUARE_R * 24 * np.sqrt(2) * K, SQUARE_R * 12 * np.sqrt(2) * K
    return ((xx - cx) / a) ** 2 + ((yy - cy) / b) ** 2 <= 1


def corridor(p, q, half):
    """Area px within `half` dp of the segment p-q (dp)."""
    yy, xx = np.mgrid[0:H, 0:W]
    (ax, ay), (bx, by) = px(*p), px(*q)
    d = np.array([bx - ax, by - ay], float)
    t = np.clip(((xx - ax) * d[0] + (yy - ay) * d[1]) / (d @ d), 0, 1)
    return np.hypot(xx - ax - t * d[0], yy - ay - t * d[1]) <= half * K


def masks():
    """The paved area of each level that changes: {8: ..., 10: ..., 12: ...}, cumulative."""
    m8 = band(9) & corridor(GATE, BRIDGE, 70) & ~corridor(SQUARE_C, GATE, 26)
    # the main street, and the paved cross's other arms (the main street alone hides behind the armory and the
    # gatehouse in the opening frame: seen in the first stills); every street stops at the square's edge
    m10 = m8 | ((band(10) & corridor(SQUARE_C, GATE, 26)) | band(10, ("paving",))) & ~square()
    crop = np.zeros((H, W), bool)
    crop[CY : CY + CH, CX : CX + CW] = True
    m12 = m10 | (band(12, ("stones", "paving")) & crop) | square()
    grow = lambda m: nd.binary_dilation(m, iterations=3)  # the painted road edge sits a little outside the band
    return {8: grow(m8), 10: grow(m10), 12: grow(m12)}


def prep():
    L = np.asarray(Image.open(GROUND / "land-l12.webp").convert("RGBA"), float)
    rgb = L[..., :3].copy()
    road = band(12) & (L[..., 3] > 250)
    earth = np.median(rgb[nd.binary_erosion(road, iterations=4)], 0)
    s = nd.gaussian_filter(square().astype(float), 4)[..., None]
    rgb = rgb * (1 - s) + earth * s  # the square drawn as bare earth, for the model to pave
    c = np.clip(rgb[CY : CY + CH, CX : CX + CW], 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / "pave_hint.png")
    Image.fromarray(c).resize(SEND, Image.LANCZOS).save(WORK / "pave_in.png")
    m = masks()
    v = c.copy()
    for n, col in ((12, (0, 160, 255)), (10, (255, 200, 0)), (8, (255, 0, 0))):
        e = m[n][CY : CY + CH, CX : CX + CW]
        v[e & ~nd.binary_erosion(e, iterations=2)] = col
    Image.fromarray(v).save(WORK / "pave_masks.png")
    print("prep", "earth", earth.round(1), {n: int(x.sum()) for n, x in m.items()})


PROMPT = (
    "Image 1 is the ground of a small medieval village seen from above at an angle (an isometric view), a hand-painted "
    "gouache illustration in the manner of a Franco-Belgian comic background: grass, and beaten-earth streets crossing "
    "it. Pave every beaten-earth street and path with old worn cobblestones: rounded grey-brown setts of uneven size, "
    "laid in rows across the street, dark earth and moss in the joints, a few stones missing at the edges where the "
    "grass creeps in, worn smooth and a little lighter down the middle where people walk. Each street keeps exactly its "
    "course and width. The round bare patch in the middle becomes a round paved square of the same cobbles, with one "
    "simple inlaid ring of paler dressed stone around it and a few radiating lines of larger flat slabs, worn, not "
    "shiny. Keep the grass, the stream and everything else exactly as it is. Same camera, scale, framing and soft light "
    "from the upper left; the same muted, low-contrast palette as the grass: cobbles in warm grey and umber, never "
    "white, never blue. No building, no person, no object, no outline, no text.")


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def oai():
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", CAP
    return O


def paint(c):
    out = WORK / f"pave_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    t = time.time()
    oai().call(out, PROMPT, [WORK / "pave_in.png"], f"{SEND[0]}x{SEND[1]}", "high", "low")
    print(json.dumps({"c": c, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def register(ref, cand):
    import cv2
    g = lambda a: cv2.GaussianBlur(a, (0, 0), 3)
    m = np.eye(2, 3, dtype=np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6)
    gray = lambda a: cv2.cvtColor(a.astype(np.float32), cv2.COLOR_RGB2GRAY)
    _, m = cv2.findTransformECC(g(gray(ref)), g(gray(cand)), m, cv2.MOTION_AFFINE, crit, None, 5)
    print("register", np.round(m, 4).tolist())
    h, w = ref.shape[:2]
    return cv2.warpAffine(cand.astype(np.float32), m, (w, h), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REFLECT).astype(float)


def cut(c):
    (WORK / "orig55").mkdir(exist_ok=True)
    for n in range(8, 13):
        o = WORK / f"orig55/land-l{n:02d}.webp"
        if not o.exists():
            shutil.copyfile(GROUND / f"land-l{n:02d}.webp", o)
    ref = np.asarray(Image.open(WORK / "pave_hint.png").convert("RGB"), float)
    cand = np.asarray(Image.open(WORK / f"pave_c{c}.png").convert("RGB").resize((CW, CH), Image.LANCZOS), float)
    cand = register(ref, cand)
    m = masks()
    # the cobbles' colour pulled toward the painted road's value, so the streets do not jump out of the land
    road = m[12][CY : CY + CH, CX : CX + CW]
    for ch in range(3):
        cm, rm = cand[..., ch][road].mean(), ref[..., ch][road].mean()
        cand[..., ch] += (rm * 0.92 - cm) * 0.6
    full = np.zeros((H, W, 3))
    full[CY : CY + CH, CX : CX + CW] = cand
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"pave_c{c}.fit.png")
    for n in range(8, 13):
        key = 12 if n == 12 else 10 if n >= 10 else 8
        L = np.asarray(Image.open(WORK / f"orig55/land-l{n:02d}.webp").convert("RGBA"), float)
        S = np.clip(nd.gaussian_filter(m[key].astype(float), FEATHER), 0, 1) * m[key]
        S = np.maximum(S, nd.gaussian_filter(nd.binary_erosion(m[key], iterations=FEATHER).astype(float), FEATHER / 2))
        S *= L[..., 3] > 250
        rgb = L[..., :3] * (1 - S[..., None]) + full * S[..., None]
        al = L[..., 3:4]
        o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)
        print("paved", n, "share", round(float(S.mean()), 4))
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-55 (docs/architecture/engine/g8-look/tracks/g8l-55/pave55.py):"
    what = {8: "the path from the gate to the high road's bridge", 9: "the path from the gate to the high road's bridge",
            10: "the main street from the campfire to the gate, the cross's other arms and the path to the bridge",
            11: "the main street from the campfire to the gate, the cross's other arms and the path to the bridge",
            12: "every inner street and a round square with an inlaid ring round the campfire"}
    for n in range(8, 13):
        e = p[f"land-l{n:02d}.webp"]
        e["how"] = e["how"].split(tag)[0] + tag + (
            f" {what[n]} paved with cobbles from one OpenAI gpt-image-2.6-sunburst repaint of level 12's heart "
            f"(candidate {c}, prompt in pave55.py), registered, value matched, pasted under the walked bands feathered "
            f"{FEATHER} px")
        if "G8L-55" not in e.get("model", ""):
            e["model"] = e.get("model", "") + " + OpenAI gpt-image-2.6-sunburst (G8L-55)"
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd = sys.argv[1]
    {"prep": prep, "paint": lambda: paint(int(sys.argv[2])), "cut": lambda: cut(int(sys.argv[2]))}[cmd]()
