"""G8L-97 on the countryside the phone shows round the late town (assets/images/village/iso/sol/, the world tiles'
sources; the bake derives their `.recul` and `.nuit`): prosperity that grows with the levels.

The phone's map frame shows column 1 of the 3 x 4 grid (terrain_11 above the island, terrain_21 below it, x -340 to
251 dp) and a thin strip of column 2; column 0 stays off screen. So:
    full (11 on)    terrain_21.v11, terrain_11.v11, terrain_12.v11: one OpenAI gpt-image-2.6-sunburst repaint each of
                    the tile as it is (prompt FULL: more small farms, tidy fields, orchards, hay, hamlets, some forest
                    kept), registered back, mean and spread matched per channel to the tile, laid over it through a
                    mask feathered EDGE_DP from each of its four sides (so it still joins its neighbours) and kept off
                    the stream's blue
    modest (9, 10)  terrain_11.v9 and terrain_21.v10: the same repaint laid only under soft patches (PATCH_SEED, about
                    PATCH_SHARE of the tile), over that level's own tile
    near (11 on)    the rows the phone shows of terrain_21 (below the wall) and terrain_11 (round the island's top)
                    repainted again as a crop (CROPS, prompt NEAR: about half of the woods cleared for small farms),
                    because the whole-tile edit left those rows almost as they were; laid over the full result under
                    the crop's mask feathered CROP_DP, then the same edge and stream masks
terrain_22 (the thin strip below on the right, .v8 from 8 on) has no late variant and is left alone.

    U=<python with numpy, scipy, pillow, opencv>
    $U world97.py paint <tile> <tag>    # one edit, WORK/<tile>_<tag>.png (refuses past CAP)
    $U world97.py near <tile> <tag>     # one crop edit, WORK/<tile>_near_<tag>.png
    $U world97.py apply                 # the five sources in place, from WORK's picks (PICK) and the HEAD originals
    $U world97.py prov
"""
import json
import pathlib
import subprocess
import sys
import time

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOL = ROOT / "assets/images/village/iso/sol"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-97"
LEDGER = HERE / "ledger.jsonl"
CAP = 4.00
TILE_DP = 591
EDGE_DP = (20, 60)
PATCH_SEED, PATCH_SHARE = 97, 0.4
PICK = {"terrain_21.v11": "a1", "terrain_11.v11": "a1", "terrain_12.v11": "a1"}
CROPS = {"terrain_21.v11": (200, 1400), "terrain_11.v11": (950, 1910)}  # tile px rows the phone shows
NEAR_PICK = {"terrain_21.v11": "a1", "terrain_11.v11": "a1"}
CROP_DP = 30
MODEST = {"terrain_11.v9": "terrain_11.v11", "terrain_21.v10": "terrain_21.v11"}
FULL = ("Image 1 is open countryside seen from above at an angle (isometric), far below and around a small fortified "
        "town: hedged fields, dark woods, an earth track, a few farms and a stream. Make this countryside visibly "
        "thriving and well tended, the land of a rich town, while it stays a dark, old-world countryside: add more "
        "small farms and two or three tiny hamlets (each house no bigger than a fingertip at this scale, much smaller "
        "than any house already in the picture, with a barn and a yard), more tidy parcels of fields in muted ochre "
        "wheat, green crops and brown ploughland, orchards in neat rows, haystacks and stooks, a fenced pasture, a "
        "small windmill far away. Keep a good part of the dark woods and the forest edges as they are, keep the "
        "hedgerows. Everything small, far away, low contrast and clearly background. Keep exactly in place: the "
        "stream, the bridges, the earth track and the picture's four edges (what touches each edge stays as it is). "
        "Same camera, scale, framing and soft light from the upper left; the same muted, low-saturation, slightly dark "
        "palette; hand-painted gouache in the manner of a Franco-Belgian comic background. No text, no people.")


NEAR = ("Image 1 is a strip of open countryside seen from above at an angle (isometric), just outside a rich "
        "fortified town: woods, hedged fields, an earth track. Show that the town's land is thriving: clear about half "
        "of the woods (keep the darkest, oldest stands and the tree belts along the hedges) and put there small "
        "farmsteads with a barn and a yard, a tiny hamlet of four or five houses, tidy parcels of muted ochre wheat, "
        "green crops and brown ploughland, an orchard in rows, haystacks, a fenced pasture with a few sheep. Every "
        "house tiny, no bigger than a fingertip at this scale, low and simple, much smaller than a town building. "
        "Everything far away, low contrast and clearly background. Keep exactly in place: the earth track, any water, "
        "and the picture's four edges (what touches each edge stays as it is). Same camera, scale, framing and soft "
        "light from the upper left; the same muted, low-saturation, slightly dark palette; hand-painted gouache in "
        "the manner of a Franco-Belgian comic background. No text, no people.")


def head(name):
    """A tile's source as HEAD fdb9056bd left it (kept in WORK/orig on the first read)."""
    o = WORK / f"orig/{name}.webp"
    if not o.exists():
        o.parent.mkdir(parents=True, exist_ok=True)
        o.write_bytes(subprocess.run(["git", "-C", str(ROOT), "show", f"fdb9056bd:assets/images/village/iso/sol/{name}.webp"],
                                     capture_output=True, check=True).stdout)
    return np.asarray(Image.open(o).convert("RGB"), float)


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def paint(tile, tag):
    out = WORK / f"{tile}_{tag}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.12 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    src = WORK / f"{tile}.in.png"
    Image.fromarray(head(tile).astype(np.uint8)).resize((1264, 2128), Image.LANCZOS).save(src)
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = "g8l-97", LEDGER, WORK / "provenance-calls.json", 50
    t = time.time()
    O.call(out, FULL, [src], "1264x2128", "high", "medium")
    (WORK / f"{tile}_{tag}.prompt.txt").write_text(FULL + "\n")
    print(json.dumps({"out": out.name, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def near(tile, tag):
    out = WORK / f"{tile}_near_{tag}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.12 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    r0, r1 = CROPS[tile]
    src = WORK / f"{tile}.near.in.png"
    Image.fromarray(head(tile)[r0:r1].astype(np.uint8)).resize((1264, r1 - r0), Image.LANCZOS).save(src)
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = "g8l-97", LEDGER, WORK / "provenance-calls.json", 50
    t = time.time()
    O.call(out, NEAR, [src], f"1264x{r1 - r0}", "high", "medium")
    print(json.dumps({"out": out.name, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def register(S, O):
    """O registered onto S (ECC affine at half size), mean and spread matched per channel."""
    S = S.astype(np.uint8)
    O = np.asarray(Image.fromarray(O.astype(np.uint8)).resize((S.shape[1], S.shape[0]), Image.LANCZOS))
    g = lambda a: cv2.GaussianBlur(cv2.cvtColor(cv2.resize(a, None, fx=.5, fy=.5), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255, (0, 0), 1.5)
    M = np.eye(2, 3, dtype=np.float32)
    try:
        _, M = cv2.findTransformECC(g(S), g(O), M, cv2.MOTION_AFFINE,
                                    (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    except cv2.error:
        M = np.eye(2, 3, dtype=np.float32)
    M[:, 2] *= 2
    R = cv2.warpAffine(O, M, (S.shape[1], S.shape[0]), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP,
                       borderMode=cv2.BORDER_REFLECT).astype(float)
    Sf = S.astype(float)
    return (R - R.mean((0, 1))) / R.std((0, 1)) * Sf.std((0, 1)) + Sf.mean((0, 1))


def with_near(tile, C):
    """The full repaint with the crop repaint laid over its rows, feathered CROP_DP inside the crop's edges."""
    if tile not in NEAR_PICK:
        return C
    r0, r1 = CROPS[tile]
    T = head(tile)
    N = register(T[r0:r1], np.asarray(Image.open(WORK / f"{tile}_near_{NEAR_PICK[tile]}.png").convert("RGB"), float))
    k = T.shape[1] / TILE_DP
    m = np.zeros(T.shape[:2])
    m[r0:r1] = 1
    m = nd.gaussian_filter(nd.binary_erosion(m > 0, iterations=int(CROP_DP * k)).astype(float), CROP_DP * k / 3)
    full = C.copy()
    full[r0:r1] = N
    return C * (1 - m[..., None]) + full * m[..., None]


def fit(tile, tag):
    """The edit registered onto the tile (ECC affine at half size), mean and spread matched per channel."""
    S = head(tile).astype(np.uint8)
    O = np.asarray(Image.open(WORK / f"{tile}_{tag}.png").convert("RGB").resize((S.shape[1], S.shape[0]), Image.LANCZOS))
    g = lambda a: cv2.GaussianBlur(cv2.cvtColor(cv2.resize(a, None, fx=.5, fy=.5), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255, (0, 0), 1.5)
    M = np.eye(2, 3, dtype=np.float32)
    try:
        _, M = cv2.findTransformECC(g(S), g(O), M, cv2.MOTION_AFFINE,
                                    (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    except cv2.error:
        M = np.eye(2, 3, dtype=np.float32)
    M[:, 2] *= 2
    R = cv2.warpAffine(O, M, (S.shape[1], S.shape[0]), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP,
                       borderMode=cv2.BORDER_REFLECT).astype(float)
    Sf = S.astype(float)
    return (R - R.mean((0, 1))) / R.std((0, 1)) * Sf.std((0, 1)) + Sf.mean((0, 1))


def edge_weight(shape):
    k = shape[1] / TILE_DP
    yy, xx = np.mgrid[: shape[0], : shape[1]]
    d = np.minimum.reduce([xx, yy, shape[1] - 1 - xx, shape[0] - 1 - yy]) / k
    return nd.gaussian_filter(np.clip((d - EDGE_DP[0]) / (EDGE_DP[1] - EDGE_DP[0]), 0, 1), 8)


def water(T):
    """The stream's blue (blue over red), grown, so the brook stays the tile's own."""
    s = nd.gaussian_filter(T, (3, 3, 0))
    return nd.gaussian_filter(nd.binary_dilation(s[..., 2] > s[..., 0] * 1.12, iterations=8).astype(float), 4)


def patches(shape):
    rng = np.random.default_rng(PATCH_SEED)
    n = nd.gaussian_filter(rng.standard_normal(shape), 60)
    t = np.quantile(n, 1 - PATCH_SHARE)
    return nd.gaussian_filter((n > t).astype(float), 20)


def save(name, rgb):
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(SOL / f"{name}.webp", "WEBP", quality=88, method=6)


def apply():
    full = {}
    for tile, tag in PICK.items():
        T, C = head(tile), with_near(tile, fit(tile, tag))
        w = edge_weight(T.shape) * (1 - water(T))
        full[tile] = C
        save(tile, T * (1 - w[..., None]) + C * w[..., None])
    for tile, src in MODEST.items():
        T = head(tile)
        w = edge_weight(T.shape) * (1 - water(T)) * patches(T.shape[:2])
        save(tile, T * (1 - w[..., None]) + full[src] * w[..., None])
    print("written", list(PICK) + list(MODEST))


def prov():
    p = ROOT / "scripts/provenance.json"
    d = json.loads(p.read_text())
    for tile in list(PICK) + list(MODEST):
        e = d[f"assets/images/village/iso/sol/{tile}.webp"]
        e["how"] = e["how"].split(" G8L-97 (")[0]  # this track's sentence is the last one: rewritten, never doubled
        if tile in PICK:
            e["how"] += (f" G8L-97 (docs/architecture/engine/g8-look/tracks/g8l-97/world97.py): levels 11 on, the tile "
                         f"repainted by OpenAI gpt-image-2.6-sunburst (candidate {PICK[tile]}, quality high, complexity "
                         f"medium, prompt FULL there: more small farms, fields, orchards, hay and hamlets, some forest "
                         f"kept), registered, mean and spread matched per channel, blended over a mask feathered "
                         f"{EDGE_DP[0]}-{EDGE_DP[1]} dp from each side and kept off the stream"
                         + (f"; the rows {CROPS[tile][0]}-{CROPS[tile][1]} px the phone shows repainted again as a crop "
                            f"(candidate {NEAR_PICK[tile]}, prompt NEAR there: about half of the woods cleared for small "
                            f"farms and a hamlet), laid over it feathered {CROP_DP} dp" if tile in NEAR_PICK else "")
                         + ", WebP q88")
        else:
            e["how"] += (f" G8L-97 (docs/architecture/engine/g8-look/tracks/g8l-97/world97.py): a first step of "
                         f"prosperity, {MODEST[tile]}'s G8L-97 repaint laid under soft patches (seed {PATCH_SEED}, about "
                         f"{int(PATCH_SHARE * 100)} % of the tile), feathered {EDGE_DP[0]}-{EDGE_DP[1]} dp from each "
                         f"side, off the stream, WebP q88")
        if "G8L-97" not in e["model"]:
            e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-97)"
    p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    subprocess.run(["npx", "biome", "format", "--write", str(p)], cwd=ROOT, check=True)  # the ledger is Biome-formatted


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "paint":
        paint(sys.argv[2], sys.argv[3])
    elif cmd == "near":
        near(sys.argv[2], sys.argv[3])
    else:
        {"apply": apply, "prov": prov}[cmd]()
