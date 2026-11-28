"""G8L-76 on the world tiles (rows 1 and 2, world50.BOX at K = 2 px per dp): the countryside tells the level.

    3      the first fields pegged out: FIELDS4's farmland at GHOST over the heath (terrain_11 .t3)
    4      FIELDS4's farmland with a wider feather (FEATHER dp, was 8) over the heath: softer plot edges
    5      + FIELDS5 and the farm estate (ESTATE: the right fallow plot's fence gone, worked plots and a second small
           shed, one crop edit); the left fallow plot gets a cart track from the farm track (PATH)
    4-6    the farmland eased (EASE of a 1.5 dp blur mixed in: fewer crisp hedge lines)
    8      the market outside the walls along the road from the east gate to the bridge (MARKET, one crop edit), .v8
    9      three fields turned orchard in fruit (ORCHARD, one crop edit), .v9
    10     G8L-62's paved road, as before, with all of the above
    11     G8L-62's hamlets: the one at the top left (on the left fallow plot) and the one by the bridge (where the
           market stands) dropped, the third (top right, off the opening frame) shrunk to SHRINK and softened

    U=/tmp/g8l-76/py
    $U world76.py spot prep|paint|keep <name> [<c>]    # estate, market, orchard
    $U world76.py view                                 # WORK/w_*.jpg, every variant at 1/2 over the frame's top/bottom
    $U world76.py tiles                                # tiles, art.json, layout.json, provenance
"""
import json, pathlib, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common76 as C  # noqa: E402
import pave55 as P  # noqa: E402
import world50 as W50  # noqa: E402
import world62 as W62  # noqa: E402
import world66 as W  # noqa: E402

WORK = C.WORK
BOX, K = W.BOX, W.K
SHAPE = (BOX[3] * K, BOX[2] * K)
GHOST = 0.45
FEATHER = 20
EASE = 0.35
SHRINK = 0.55

# dp polygons, drawn on WORK/c08_*, c09_* views
ESTATE = [(140, -365), (240, -372), (330, -330), (330, -255), (250, -238), (140, -280)]
PATH = [(-128, -318), (-60, -330), (0, -342), (38, -352)]  # the left fallow plot's corner to the farm track
MARKET = [(108, 452), (128, 402), (240, 362), (335, 356), (348, 396), (262, 448), (160, 474)]
ORCHARDS = [
    [(58, -292), (150, -300), (232, -262), (228, -208), (150, -190), (64, -216)],  # right of the track, below the estate
    [(-150, -228), (-60, -240), (-18, -222), (-26, -176), (-118, -168), (-160, -186)],  # left of the track, low
    [(56, -365), (140, -372), (150, -322), (60, -312)],  # the strip right of the track, top
]
HAMLET_B = ((220, -378), (62, 32))  # the cluster inside hamlet_b's edit: centre and half sizes, dp

SPOTS = {  # crop (x, y, w, h dp), model size
    "estate": ((-200, -440, 560, 240), (2240, 960)),
    "market": ((40, 300, 360, 240), (1440, 960)),
    "orchard": ((-300, -420, 660, 280), (2112, 896)),
}
KEEP = ("Keep everything else exactly as it is, same place and size: every other field, hedge, tree, track and the "
        "stream. Same camera, scale, framing and soft light from the upper left; the same muted, desaturated palette "
        "and calm low contrast; hand-painted gouache in the manner of a Franco-Belgian comic background, seen from above "
        "at an angle (isometric), everything small and far away. No person, no animal, no flag, no emblem, no sign, no "
        "text, no border.")
PROMPTS = {
    "estate": (
        "Image 1 is farmland around a village seen from above at an angle. The farm at the top has grown. On the right, "
        "where a fenced fallow plot was, its fence is gone and the plot (washed pale earth in image 1) is now the "
        "farm's worked ground: four or five long kitchen-garden strips and small plots side by side, rows of cabbages, "
        "beans and leeks, one strip of fresh turned earth, narrow grass paths between them, and at its upper corner "
        "one small low shed of weathered grey wood with a mossy thatched roof, open on one side, a few crates by it; "
        "the shed is small, no bigger than one garden strip is wide. On the left, the fenced fallow plot stays exactly "
        "as it is, and the pale line drawn from its right corner to the main track becomes a narrow grassy cart track "
        "with two worn wheel ruts. " + KEEP),
    "market": (
        "Image 1 is the edge of a small walled town seen from above at an angle, with a cobbled road running from the "
        "town gate down to a stone bridge, and fields below it. The town now holds a weekly market outside its walls: "
        "on the washed pale patch of trodden earth along the lower side of the road, paint a small country market seen "
        "from far away, in two loose rows along the road: five or six small open stalls, each a trestle table under a "
        "plain cloth awning in faded off-white, dull ochre or brown (plain cloth, no stripes, no pattern), with baskets "
        "of produce, two small hand carts, stacks of crates, a few barrels and sacks, scattered straw on the earth. "
        "Everything is small and low: a stall no wider than the road, nothing tall, no house, no tower, no tent, no "
        "roofed building. The road, the bridge, the grass above the road and the fields around stay exactly as they "
        "are. " + KEEP),
    "orchard": (
        "Image 1 is farmland at harvest time around a village, seen from above at an angle. Three fields, washed a flat "
        "pasture green in image 1, have been planted as orchards: in each, rows of small round fruit trees in a neat "
        "grid that follows the field's own direction, dark green crowns dotted with red and gold apples, a little "
        "windfall fruit and short grass between the rows, the field's hedge kept round it. The trees are small, as far "
        "away as the hedges' shrubs. Every other field, the fallow plot, the garden strips and the shed stay exactly as "
        "they are. " + KEEP),
}


def px(p):
    return W.px(p)


def poly_mask(polys):
    return W62.mask_of(lambda d: [d.polygon([px(p) for p in poly], fill=255) for poly in polys], SHAPE)


def line_mask(pts, half_w):
    return W.line_mask(pts, half_w, SHAPE)


def feather(m, f):
    return np.clip(nd.gaussian_filter(m.astype(float), f * K / 2), 0, 1)


# ---- the worlds ------------------------------------------------------------------------------------------------------

def eased(img):
    return img * (1 - EASE) + nd.gaussian_filter(img, (1.5 * K, 1.5 * K, 0)) * EASE


def farm():
    return eased(W.world("farm"))


def crop_of(img, name):
    (x, y, w, h), _ = SPOTS[name]
    return img[(y - BOX[1]) * K : (y - BOX[1] + h) * K, (x - BOX[0]) * K : (x - BOX[0] + w) * K]


def land_over(img, n):
    """img with level n's island land laid on (the model's context for the market; never pasted)."""
    out = img.copy()
    L = np.asarray(Image.open(C.GROUND / f"land-l{n:02d}.webp").convert("RGBA"), float)
    x0, y0 = (C.AREA[0] - BOX[0]) * K, (C.AREA[1] - BOX[1]) * K
    a = L[..., 3:4] / 255
    sl = out[y0 : y0 + C.H, x0 : x0 + C.W]
    out[y0 : y0 + C.H, x0 : x0 + C.W] = sl * (1 - a) + L[..., :3] * a
    return out


def wash(img, m, col, k=0.8):
    s = feather(m, 2)[..., None] * k
    return img * (1 - s) + np.array(col, float) * s


def hint(name):
    if name == "estate":
        img = farm()
        img = wash(img, poly_mask([ESTATE]), (150, 128, 96))
        img = wash(img, line_mask(PATH, 3), (156, 140, 104), 0.7)
    elif name == "market":
        img = land_over(estate(W.world("ripe")), 8)
        img = wash(img, poly_mask([MARKET]), (150, 132, 100))
    else:
        img = market(estate(W.world("ripe")))
        img = wash(img, poly_mask(ORCHARDS), (104, 116, 64), 0.85)
    return img


def spot_prep(name):
    c = np.clip(crop_of(hint(name), name), 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"s_{name}_hint.png")
    Image.fromarray(c).resize(SPOTS[name][1], Image.LANCZOS).save(WORK / f"s_{name}_in.png")
    print("spot prep", name, c.shape)


def spot_keep(name, c):
    ref = np.asarray(Image.open(WORK / f"s_{name}_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"s_{name}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = P.register(ref, cand)
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"s_{name}.png")
    print("kept", name, c)


def paste(base, name, m, f=6):
    """The kept edit of `name` on `base` under mask m (full world px), feathered f dp, colour fitted on a ring."""
    (x, y, w, h), _ = SPOTS[name]
    edit = np.asarray(Image.open(WORK / f"s_{name}.png").convert("RGB"), float)
    full = np.zeros_like(base)
    ys, xs = slice((y - BOX[1]) * K, (y - BOX[1] + h) * K), slice((x - BOX[0]) * K, (x - BOX[0] + w) * K)
    full[ys, xs] = edit
    inside = np.zeros(m.shape, bool)
    inside[ys, xs] = True
    m = m & nd.binary_erosion(inside, iterations=4)
    ring = nd.binary_dilation(m, iterations=10 * K) & ~m & inside
    full += (base[ring].mean(0) - full[ring].mean(0))[None, None, :] * 0.8
    s = feather(nd.binary_dilation(m, iterations=f * K // 2), f)[..., None] * inside[..., None]
    return base * (1 - s) + full * s


def estate(img):
    return paste(img, "estate", poly_mask([ESTATE]) | line_mask(PATH, 5), 6)


def market(img):
    return paste(img, "market", poly_mask([MARKET]), 6)


def orchard(img):
    """The orchards as painted (the model filled each field to its hedge): where the edit differs from the land it
    was given, within 24 dp of the washed fields."""
    (x, y, w, h), _ = SPOTS["orchard"]
    ys, xs = slice((y - BOX[1]) * K, (y - BOX[1] + h) * K), slice((x - BOX[0]) * K, (x - BOX[0] + w) * K)
    edit = np.asarray(Image.open(WORK / "s_orchard.png").convert("RGB"), float)
    base = market(estate(W.world("ripe")))[ys, xs]
    d = nd.gaussian_filter(np.abs(edit - base).sum(-1), 3 * K) > 40
    m = np.zeros(SHAPE, bool)
    m[ys, xs] = nd.binary_closing(nd.binary_opening(d, iterations=2 * K), iterations=4 * K)
    return paste(img, "orchard", m & nd.binary_dilation(poly_mask(ORCHARDS), iterations=24 * K), 3)


def hamlet_small(img):
    """hamlet_b's cluster (its kept G8L-66 edit) scaled to SHRINK about its centre, contrast and colour softened."""
    (cx, cy), (rx, ry) = HAMLET_B
    W62.WORK = W.WORK
    (x, y, w, h), _ = W62.SPOTS["hamlet_b"]
    edit = np.asarray(Image.open(W.WORK / "s_hamlet_b.png").convert("RGB"), float)
    ex, ey = (cx - x) * K, (cy - y) * K
    pw, ph = int(rx * K * 1.3), int(ry * K * 1.3)
    patch = edit[int(ey - ph) : int(ey + ph), int(ex - pw) : int(ex + pw)]
    sw, sh = int(patch.shape[1] * SHRINK), int(patch.shape[0] * SHRINK)
    small = np.asarray(Image.fromarray(np.clip(patch, 0, 255).astype(np.uint8)).resize((sw, sh), Image.LANCZOS), float)
    mean = small.mean((0, 1))
    small = (small - mean) * 0.75 + mean
    grey = small.mean(-1, keepdims=True)
    small = small * 0.8 + grey * 0.2
    X, Y = px((cx, cy))
    out = img.copy()
    y0, x0 = int(Y - sh / 2), int(X - sw / 2)
    region = out[y0 : y0 + sh, x0 : x0 + sw]
    yy, xx = np.mgrid[0:sh, 0:sw]
    e = (((xx - sw / 2) / (rx * K * SHRINK)) ** 2 + ((yy - sh / 2) / (ry * K * SHRINK)) ** 2) <= 1
    ring = nd.binary_dilation(e, iterations=6) & ~e
    small += (region[ring].mean(0) - small[ring].mean(0)) * 0.6
    s = np.clip(nd.gaussian_filter(e.astype(float), 3), 0, 1)[..., None]
    out[y0 : y0 + sh, x0 : x0 + sw] = region * (1 - s) + small * s
    return out


def variants():
    """{variant: (image, tiles to write)}"""
    heath = W.heath()
    f = farm()
    s4 = feather(poly_mask(W.FIELDS4), FEATHER)[..., None]
    s5 = np.maximum(s4, feather(poly_mask(W.FIELDS5 + [ESTATE]) | line_mask(PATH, 5), FEATHER)[..., None])
    fe = estate(f)
    ripe = estate(W.world("ripe"))
    v8 = market(ripe)
    v9 = orchard(v8)
    road = orchard(market(estate(W.with_road())))
    W62.WORK = W.WORK
    all6 = list(W50.TILES)
    return {
        ".t3": (f, ["terrain_11"]),  # laid by write() on the shipped tile at its own size, under s4 * GHOST
        ".t4": (heath * (1 - s4) + f * s4, all6),
        ".t5": (heath * (1 - s5) + fe * s5, all6),
        ".t4-8": (fe, all6),
        ".t7-12": (ripe, all6),
        ".v8": (v8, ["terrain_21", "terrain_22"]),
        ".v9": (v9, ["terrain_11"]),
        ".v10": (road, ["terrain_20", "terrain_21"]),
        ".v11": (hamlet_small(road), ["terrain_11", "terrain_12", "terrain_21"]),
    }


HOW = {
    ".t3": f"level 3: the heath with FIELDS4's farmland laid at {GHOST} over it, the first fields pegged out",
    ".t4": f"level 4: the heath with the farmland in FIELDS4 feathered {FEATHER} dp",
    ".t5": f"level 5: the heath with the farmland in FIELDS4, FIELDS5 and the farm estate, feathered {FEATHER} dp",
    ".t4-8": "level 6: the whole farmland",
    ".t7-12": "levels 7 on: the farmland ripe",
    ".v8": "levels 8 on: the ripe farmland with the market by the bridge (one crop edit, prompt market there)",
    ".v9": "levels 9 on: .v8 with three fields turned orchard (one crop edit, prompt orchard there)",
    ".v10": "levels 10 on: .v9 with G8L-62's paved road (world66's edit)",
    ".v11": f"levels 11 on: .v10 with G8L-66's top-right hamlet cluster shrunk to {SHRINK} and softened (the other two "
            "dropped)",
}
COMMON = ("; the farmland (world66.py) eased with a 1.5 dp blur at 0.35 for levels 4 to 6, the farm estate from 5 (the "
          "right fallow plot's fence gone, garden strips and a small shed, one crop edit, prompt estate there) and a "
          "cart track to the left fallow plot")


def write(img, variant, tiles, prov):
    tag = "; G8L-76 (docs/architecture/engine/g8-look/tracks/g8l-76/world76.py)"
    for t in tiles:
        tx, ty = W50.TILES[t]
        tw, th = Image.open(C.SOL / f"{t}.webp").size
        x0, y0 = (tx - BOX[0]) * K, (ty - BOX[1]) * K
        crop = np.clip(img[y0 : y0 + W50.TILE_DP[1] * K, x0 : x0 + W50.TILE_DP[0] * K], 0, 255).astype(np.uint8)
        name = f"{t}{variant}"
        out = Image.fromarray(crop).resize((tw, th), Image.LANCZOS)
        if variant == ".t3":  # the era-1 tile kept at its own pixels (it carries G8L-62's plots), the fields ghosted on
            s = feather(poly_mask(W.FIELDS4), FEATHER)[y0 : y0 + W50.TILE_DP[1] * K, x0 : x0 + W50.TILE_DP[0] * K]
            s = np.asarray(Image.fromarray((s * 255).astype(np.uint8)).resize((tw, th), Image.LANCZOS), float)[..., None]
            s = s / 255 * GHOST
            own = np.asarray(Image.open(C.SOL / f"{t}.webp").convert("RGB"), float)
            out = Image.fromarray(np.clip(own * (1 - s) + np.asarray(out, float) * s, 0, 255).astype(np.uint8))
        out.save(C.SOL / f"{name}.webp", "WEBP", quality=86, method=6)
        key = f"assets/images/village/iso/sol/{name}.webp"
        sib = f"assets/images/village/iso/sol/{t}.t7-12.webp"
        e = dict(prov.get(key) or prov[sib])
        e["how"] = e["how"].split(tag)[0] + tag + ": " + HOW[variant] + (COMMON if variant != ".t3" else "") + ", WebP q86"
        if "G8L-76" not in e["model"]:
            e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-76)"
        prov[key] = e
        for d in (".recul", ".nuit"):  # placeholders and entries the bake rewrites (G8L-62's note)
            dk = f"assets/images/village/iso/sol/{name}{d}.webp"
            if not (C.ROOT / dk).exists():
                (C.ROOT / dk).write_bytes((C.ROOT / f"assets/images/village/iso/sol/{t}.t7-12{d}.webp").read_bytes())
            if dk not in prov:
                prov[dk] = dict(prov[f"assets/images/village/iso/sol/{t}.t7-12{d}.webp"], derived_from=key)
        print("wrote", name)


def tiles():
    prov_path = C.ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    for v, (img, ts) in variants().items():
        write(img, v, ts, prov)
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    W62.register_variant(["terrain_11"], ".t3", 3)
    W62.register_variant(["terrain_21", "terrain_22"], ".v8", 8)
    W62.register_variant(["terrain_11"], ".v9", 9)


def view():
    vs = variants()
    for v, (img, _) in vs.items():
        im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
        im = im.crop(((-330 - BOX[0]) * K, (-460 - BOX[1]) * K, (380 - BOX[0]) * K, (540 - BOX[1]) * K))
        im.resize((im.size[0] // 2, im.size[1] // 2)).save(WORK / f"w{v}.jpg", quality=85)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "spot":
        n = a[2]
        {"prep": lambda: spot_prep(n),
         "paint": lambda: C.call(WORK / f"s_{n}_c{a[3]}.png", PROMPTS[n], WORK / f"s_{n}_in.png", SPOTS[n][1]),
         "keep": lambda: spot_keep(n, int(a[3]))}[a[1]]()
    else:
        {"view": view, "tiles": tiles}[a[0]]()
