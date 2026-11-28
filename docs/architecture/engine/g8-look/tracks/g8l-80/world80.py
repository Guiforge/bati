"""G8L-80 on the world tiles (rows 1 and 2, world50.BOX at K = 2 px per dp), over G8L-76's world76.py.

    7 on   the level 6 farmland kept (the estate's .t4-8), only haystacks added (HAY, one crop edit), in place of the
           ripe gold palette: the fields no longer change colour from 6 to 7
    6 on   the brook below the arched bridge hidden under the woods' canopy, seen in three painted gaps with dark
           banks (BROOK, one crop edit), in every farmland variant
    8 on   the market redone 1.5 times bigger: awnings in two or three plain colours, crates, a few people, a path to
           the bridge (MARKET, one crop edit)
    9 on   the orchards redone: bigger, wider-spaced fruit trees with cast shadows and fruit colour (ORCHARD)
    1 to 12 the two fenced fallow plots of the era-1 tile and the farm worked: crops, stakes, a scarecrow (PLOTS)

    U=/tmp/g8l80/py/run
    $U world80.py spot prep|paint|keep <name> [<c>]   # brook, hay, market, orchard, plots
    $U world80.py view                                # WORK/w80_*.jpg
    $U world80.py tiles                               # tiles, art.json, layout.json, provenance
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common80 as C80  # noqa: E402

sys.path.insert(0, str(HERE.parent / "g8l-76"))
import world76 as W76  # noqa: E402

C, W, W50, W62 = C80.C, W76.W, W76.W50, W76.W62
WORK = C80.WORK
BOX, K, SHAPE = W76.BOX, W76.K, W76.SHAPE

KEEP = W76.KEEP
NOTHING = ("No crest, no animal, no emblem, no flag, no sign, no text, no border. Plain cloth only: aucun animal ni "
           "emblème, tissu uni.")
SPOTS = {  # crop (x, y, w, h dp), model size
    "brook": ((-250, 380, 500, 770), (1024, 1584)),
    "hay": ((-480, -560, 960, 480), (2048, 1024)),
    "market": ((0, 280, 440, 280), (1536, 976)),
    "orchard": ((-300, -420, 660, 280), (2112, 896)),
    "plots": ((-200, -180, 460, 620), (1024, 1376)),
}
PLOTS = [(-118, -142, 122, 75), (88, -128, 122, 76), (-8, 338, 136, 85)]  # dp boxes: G8L-62's era-1 plots A, B, C
PLOT_TILES = {"terrain_11": ("", ".t3"), "terrain_21": (".t3",)}  # the era-1 tiles that carry them (levels 1 to 3)
MARKET = [(100, 455), (118, 400), (235, 352), (345, 350), (375, 405), (330, 455), (250, 480), (150, 490)]
MARKET_PATH = [(112, 452), (80, 458), (42, 462)]  # to the arched bridge's foot
PROMPTS = {
    "brook": (
        "Image 1 is woods and small fields below a village, seen from above at an angle. A thin pale brook runs down the "
        "middle of the picture, but it is painted like a flat ribbon laid on top of the trees, crossing over their "
        "crowns. Make it a real woodland brook that lies on the ground under the trees: wherever it passes through the "
        "woods, the trees' crowns, leaves and undergrowth close over it and hide it completely, the canopy continuous "
        "and dense, so no water shows there at all. The brook is seen only in three short open stretches where it "
        "crosses open ground (just below the top, about the middle, and across the ploughed field near the bottom): "
        "there it is a narrow sunken stream of dark water, deep brown-green with a few small pale glints, in a little "
        "cut with dark earthy banks, a few stones, reeds and grass overhanging it, never pale, never a bright line. "
        "Its course stays the same. " + KEEP),
    "hay": (
        "Image 1 is farmland around a village in early summer, seen from above at an angle. Keep every field exactly "
        "its colour: this is the same day, the same green and brown land. The hay is being made: in four or five of "
        "the grass and meadow fields (never the ploughed brown fields, never the garden strips, never the fenced plot) "
        "the grass is mown in soft pale stripes and haystacks stand on it: round stacks and loaf-shaped ricks of "
        "clearly different sizes and shapes, a few in a loose row, one half built with a wooden ladder against it, "
        "some freshly made and straw-gold, some older and greyer, each with its own short shadow toward the lower "
        "right. They are small and far away, a stack no wider than a hedge tree's crown. " + KEEP),
    "market": (
        "Image 1 is the edge of a small walled town seen from above at an angle, with a road running from the town "
        "down to a stone bridge over a brook, and fields below it. The town holds a weekly market outside its walls, on "
        "the washed pale patch of trodden earth below the road: paint a lively small country market seen from far away. "
        "Eight to ten open stalls in loose rows, each a trestle table under a plain cloth awning; the awnings in three "
        "plain colours, faded madder red, warm ochre and a muted slate blue, mixed, aucun animal ni emblème, tissu uni "
        "(plain cloth, no stripes, no pattern, no sign); baskets of produce, stacks of wooden crates, barrels and "
        "sacks, two hand carts, scattered straw; nine or ten tiny people, buyers and sellers, each as small as a "
        "stall's table is wide; one lantern on a short wooden post at the market's corner by the road. A trodden earth "
        "path leaves the market's left end and joins the road at the stone bridge. Everything stays low and flat, "
        "simple and less detailed than the town's buildings: no stall taller than it is wide, no tent, no house, no "
        "tower, no roofed building. The road, the bridge, the brook, the grass above the road and the fields around "
        "stay exactly as they are. " + KEEP + " " + NOTHING),
    "orchard": (
        "Image 1 is farmland around a village in summer, seen from above at an angle. Three fields, washed a flat "
        "pasture green in image 1, are old orchards: in each, a few rows of well-spaced fruit trees, clearly trees and "
        "not bushes or vines, each crown a round dome about twice the size of a hedge shrub, with bare grass showing "
        "between the trees, every tree casting a soft dark shadow on the grass toward the lower right; dark green "
        "crowns dotted with red and gold apples and a few pale blossoms, windfall fruit in the grass, a ladder against "
        "one tree, the field's hedge kept round it. The rows follow each field's own direction, slightly irregular, "
        "a missing tree here and there. Every other field, the haystacks, the fenced plot, the garden strips and the "
        "shed stay exactly as they are. " + KEEP),
    "plots": (
        "Image 1 is a small young village on a wild heath, seen from above at an angle. Three small square plots "
        "behind wattle and rail fences (two near the top, one at the bottom) are bare empty earth and look abandoned. "
        "Make each one a worked kitchen garden that a family tends: neat rows of young vegetables (cabbages, leeks, "
        "beans climbing on stakes), a strip of freshly dug dark earth, a short row of tall maize or sunflowers in one, "
        "a scarecrow in an old coat and a straw hat standing in another, a wheelbarrow or a water butt by the third, "
        "a narrow trodden path inside; the fences kept as they are, each plot keeps its place and size. Nothing else "
        "changes: the stream, the paths, the grass, the heath, the trees and the village ground stay exactly as they "
        "are. " + KEEP),
}


def base6():
    """The level 6 farmland exactly as shipped (.t4-8: the eased farm with the estate)."""
    f = WORK / "base6.png"
    if f.exists():
        return np.asarray(Image.open(f).convert("RGB"), float)
    img = W76.estate(W76.farm())
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f)
    return img


COURSE = [(4, 392)] + W.BROOK  # the brook from the basin's lip
GAPS = ((400, 500), (798, 852), (905, 965))  # dp rows where the brook shows, open ground
WATER = (44.0, 52.0, 42.0)  # dark brown-green


def paste_edit(img, name, m, f):
    """The kept edit of `name` on img under mask m (full world px), feathered f dp (world76's paste, this WORK)."""
    W76.WORK = WORK
    W76.SPOTS.update(SPOTS)
    return W76.paste(img, name, m, f)


def brook(img):
    """The brook under the canopy (the BROOK edit along its course), shown in GAPS with dark water and dark banks."""
    course = W.line_mask(COURSE, 16, SHAPE)
    out = paste_edit(img, "brook", course, 6)
    yy = np.arange(SHAPE[0]) / K + BOX[1]
    g = np.zeros(SHAPE[0])
    for a, b in GAPS:
        g = np.maximum(g, np.clip(np.minimum(yy - a, b - yy) / 8, 0, 1))
    g = nd.gaussian_filter1d(g, 4 * K)[:, None]
    water = nd.gaussian_filter(W.line_mask(COURSE, 4, SHAPE).astype(float), 1.5)
    bank = nd.gaussian_filter((W.line_mask(COURSE, 9, SHAPE)).astype(float), 3) * (1 - water)
    lum = img.mean(-1, keepdims=True)
    wet = np.array(WATER) + (lum - lum[W.line_mask(COURSE, 4, SHAPE)].mean()) * 0.45
    shown = img * (1 - bank[..., None] * 0.45)
    shown = shown * (1 - water[..., None]) + wet * water[..., None]
    k = g[..., None] * (bank + water).clip(0, 1)[..., None]
    return out * (1 - k) + shown * k


def changed(name, base, thresh=40, open_=2, close=4):
    """Where the kept edit of `name` differs from `base` (full world px), opened and closed (world76's orchard)."""
    (x, y, w, h), _ = SPOTS[name]
    ys, xs = slice((y - BOX[1]) * K, (y - BOX[1] + h) * K), slice((x - BOX[0]) * K, (x - BOX[0] + w) * K)
    edit = np.asarray(Image.open(WORK / f"s_{name}.png").convert("RGB"), float)
    region = base[ys, xs]
    hh, ww = min(edit.shape[0], region.shape[0]), min(edit.shape[1], region.shape[1])
    d = nd.gaussian_filter(np.abs(edit[:hh, :ww] - region[:hh, :ww]).sum(-1), 2 * K) > thresh
    m = np.zeros(SHAPE, bool)
    m[ys, xs][:hh, :ww] = nd.binary_closing(nd.binary_opening(d, iterations=open_ * K), iterations=close * K)
    return m


def hay(img):
    """The haystacks and mown stripes as painted: where the edit differs from the farmland."""
    return paste_edit(img, "hay", changed("hay", img, 30, 1, 3), 3)


def seven():
    """Levels 7 on, before their own additions: the level 6 farmland, the brook hidden, the haystacks."""
    f = WORK / "seven.png"
    if f.exists():
        return np.asarray(Image.open(f).convert("RGB"), float)
    img = brook(hay(base6()))
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f)
    return img


def market_mask():
    return W76.poly_mask([MARKET]) | W.line_mask(MARKET_PATH, 5, SHAPE)


MARKET_EARTH = 0.86  # the trodden earth's pale tops, darkened: the brightest ground of its corner after one bake


def market(img):
    out = paste_edit(img, "market", market_mask(), 6)
    lum = out.mean(-1)
    k = W76.feather(market_mask(), 4) * np.clip((lum - 110) / 40, 0, 1)
    return out * (1 - (1 - MARKET_EARTH) * k)[..., None]


def orchard(img):
    """The orchards as painted, where the edit differs from its input, within 24 dp of the washed fields."""
    near = nd.binary_dilation(W76.poly_mask(W76.ORCHARDS), iterations=24 * K)
    return paste_edit(img, "orchard", changed("orchard", market(seven())) & near, 3)


def road(img):
    """G8L-62's paved road (world66's kept edit) on img, as world66's with_road lays it."""
    W62.WORK = W.WORK
    return W62.paste_spot(img, "road", feather=6)[0]


def variants():
    """{variant: (image, tiles to write)}: every farmland variant of levels 6 on."""
    s7 = seven()
    v8 = market(s7)
    v10 = orchard(market(road(s7)))
    return {
        ".t4-8": (brook(base6()), ["terrain_21"]),
        ".t7-12": (s7, list(W50.TILES)),
        ".v8": (v8, ["terrain_21", "terrain_22"]),
        ".v9": (orchard(v8), ["terrain_11"]),
        ".v10": (v10, ["terrain_20", "terrain_21"]),
        ".v11": (W76.hamlet_small(v10), ["terrain_11", "terrain_12", "terrain_21"]),
    }


HOW = {
    ".t4-8": "level 6: the whole farmland; G8L-80: the brook below the arched bridge under the canopy, three gaps",
    ".t7-12": "levels 7 on: the level 6 farmland kept (G8L-80: no longer the ripe palette) with haystacks (one crop "
              "edit, prompt hay there) and the brook under the canopy",
    ".v8": "levels 8 on: .t7-12 with G8L-80's market by the bridge, 1.5 times bigger, a path to the bridge (one crop "
           "edit, prompt market there)",
    ".v9": "levels 9 on: .v8 with three fields turned orchard (G8L-80: one crop edit, prompt orchard there, bigger "
           "spaced trees with shadows)",
    ".v10": "levels 10 on: .v9 with G8L-62's paved road (world66's edit)",
    ".v11": f"levels 11 on: .v10 with G8L-66's top-right hamlet cluster shrunk to {W76.SHRINK} and softened",
}


def tiles():
    prov_path = C.ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    W76.HOW.update(HOW)
    W76.COMMON = W76.COMMON.replace("G8L-76", "G8L-76") + "; G8L-80 (docs/architecture/engine/g8-look/tracks/g8l-80/world80.py)"
    plots_tiles(prov)
    for v, (img, ts) in variants().items():
        W76.write(img, v, ts, prov)
        for t in ts:
            e = prov[f"assets/images/village/iso/sol/{t}{v}.webp"]
            if "G8L-80" not in e["model"]:
                e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-80)"
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


def view():
    for v, (img, _) in variants().items():
        im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
        im = im.crop(((-330 - BOX[0]) * K, (-460 - BOX[1]) * K, (380 - BOX[0]) * K, (1000 - BOX[1]) * K))
        im.resize((im.size[0] // 3, im.size[1] // 3)).save(WORK / f"w80{v}.jpg", quality=85)


def plot_boxes():
    from PIL import ImageDraw
    im = Image.new("L", (SHAPE[1], SHAPE[0]), 0)
    d = ImageDraw.Draw(im)
    for x, y, w, h in PLOTS:
        d.rectangle([W.px((x, y)), W.px((x + w, y + h))], fill=255)
    return np.asarray(im) > 127


def plots_tiles(prov):
    """The plots edit (on level 3's composite) laid into the era-1 tiles at their own pixels, where it differs from
    its input inside the plot boxes, feathered 3 dp."""
    m = changed("plots", spot_base("plots"), 30, 1, 4) & plot_boxes()
    s = nd.gaussian_filter(nd.binary_dilation(m, iterations=2 * K).astype(float), 3 * K / 2)
    (x, y, w, h), _ = SPOTS["plots"]
    edit = np.zeros(SHAPE + (3,))
    ys, xs = slice((y - BOX[1]) * K, (y - BOX[1] + h) * K), slice((x - BOX[0]) * K, (x - BOX[0] + w) * K)
    e = np.asarray(Image.open(WORK / "s_plots.png").convert("RGB"), float)
    edit[ys, xs] = e[: edit[ys, xs].shape[0], : edit[ys, xs].shape[1]]
    tag = "; G8L-80 (docs/architecture/engine/g8-look/tracks/g8l-80/world80.py)"
    for t, vs in PLOT_TILES.items():
        tx, ty = W50.TILES[t]
        x0, y0 = (tx - BOX[0]) * K, (ty - BOX[1]) * K
        sl = (slice(y0, y0 + W50.TILE_DP[1] * K), slice(x0, x0 + W50.TILE_DP[0] * K))
        if not s[sl].any():
            continue
        for v in vs:
            f = C.SOL / f"{t}{v}.webp"
            own = Image.open(f).convert("RGB")
            size = own.size
            k = np.asarray(Image.fromarray((s[sl] * 255).astype(np.uint8)).resize(size, Image.LANCZOS), float)[..., None] / 255
            ed = np.asarray(Image.fromarray(np.clip(edit[sl], 0, 255).astype(np.uint8)).resize(size, Image.LANCZOS), float)
            o = np.asarray(own, float) * (1 - k) + ed * k
            Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(f, "WEBP", quality=86, method=6)
            key = f"assets/images/village/iso/sol/{t}{v}.webp"
            e_ = prov[key]
            e_["how"] = e_["how"].split(tag)[0] + tag + ": G8L-62's fenced plots worked (crops, stakes, a scarecrow), one " \
                "crop edit on level 3's land (prompt plots there) laid where it differs, feathered 3 dp"
            if "G8L-80" not in e_["model"]:
                e_["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-80)"
            print("plots into", f.name, round(float(k.mean()), 4))


def spot_base(name):
    if name == "plots":
        return C.composite(3, K)[0]
    if name == "orchard":
        return W76.wash(market(seven()), W76.poly_mask(W76.ORCHARDS), (104, 116, 64), 0.85)
    if name == "market":
        img = W76.land_over(seven(), 8)
        return W76.wash(img, market_mask(), (150, 132, 100))
    return base6()


def crop_of(img, name):
    (x, y, w, h), _ = SPOTS[name]
    return img[(y - BOX[1]) * K : (y - BOX[1] + h) * K, (x - BOX[0]) * K : (x - BOX[0] + w) * K]


def spot_prep(name):
    c = np.clip(crop_of(spot_base(name), name), 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"s_{name}_hint.png")
    Image.fromarray(c).resize(SPOTS[name][1], Image.LANCZOS).save(WORK / f"s_{name}_in.png")
    print("spot prep", name, c.shape)


def spot_keep(name, c):
    ref = np.asarray(Image.open(WORK / f"s_{name}_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"s_{name}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = W76.P.register(ref, cand)
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"s_{name}.png")
    print("kept", name, c, "mean diff", np.round(np.abs(cand - ref).mean(), 2))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "spot":
        n = a[2]
        {"prep": lambda: spot_prep(n),
         "paint": lambda: C80.call(WORK / f"s_{n}_c{a[3]}.png", PROMPTS[n], WORK / f"s_{n}_in.png", SPOTS[n][1]),
         "keep": lambda: spot_keep(n, int(a[3]))}[a[1]]()
    elif a[0] == "try":  # try brook x y w h scale out
        x, y, w, h = map(int, a[2:6])
        C.grid_view({"brook": lambda: brook(base6()), "seven": seven, "market": lambda: market(seven())}[a[1]](), (x, y, w, h), (BOX[0], BOX[1]), K, a[7], 50, float(a[6]))
    elif a[0] in ("tiles", "view"):
        {"tiles": tiles, "view": view}[a[0]]()
    elif a[0] == "grid":  # grid x y w h scale out
        x, y, w, h = map(int, a[1:5])
        C.grid_view(base6(), (x, y, w, h), (BOX[0], BOX[1]), K, a[6], 50, float(a[5]))
