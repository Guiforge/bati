"""G8L-66: a stream you can follow, fields that are not a chequerboard (world tiles, rows 1 and 2, BOX of world50.py).

The farmland of levels 4 to 12 is grown out of the heath of levels 1 to 3 (G8L-62's `h_world.png`, the same land at
K px per dp): OpenAI gpt-image-2.6-sunburst clears it into an irregular patchwork (fields of many sizes and
orientations, curved hedges and tracks, fallow and grazed plots, one farmstead with its yard and track), keeps the
heath's mixed woods, and paints the stream as lit water with banks, stones and a ford, plus the brook that leaves the
arched bridge's basin. Two overlapping halves (fields55.py's method). Then:

    .t4    level 4: the heath, with the farmland pasted only in the fields nearest the village (FIELDS4)
    .t5    level 5: more of them (FIELDS5)
    .t4-8  levels 6 on (its fromLevel moves to 6): the whole farmland
    .t7-12 the farmland ripe (one edit per half): wheat in several golds, ploughland, stubble, pasture stays
    .v10   .t7-12 plus G8L-62's paved road (its crop edit redone on this land)
    .v11   .v10 plus G8L-62's three hamlets (redone on this land)

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U world66.py prep                      # WORK/f_<half>_in.png from the heath, stream, brook and farm drawn in
    $U world66.py paint farm|ripe <half> <c>
    $U world66.py keep farm|ripe <half> <c>
    $U world66.py spot prep|paint|keep <name> [<c>]   # road, hamlet_a, hamlet_b, hamlet_c
    $U world66.py view                      # WORK/view_*.jpg, the worlds at 1/4 with the field masks
    $U world66.py tiles                     # every variant's tiles, art.json, layout.json, provenance
"""
import json, pathlib, sys, time

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-50"), str(HERE.parent / "g8l-55"), str(HERE.parent / "g8l-62")]
import world50 as W50  # noqa: E402
import fields55 as F55  # noqa: E402
import world62 as W62  # noqa: E402

ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-66"
SOL = ROOT / "assets/images/village/iso/sol"
BOX = W50.BOX
K = 2
HALF = F55.HALF
SEND = F55.SEND
SESSION, CAP = "g8l-66", 4.0
LEDGER = HERE / "ledger.jsonl"
EDGE = 60

# the brook out of the arched bridge's basin (high_road at 18,17: its pond about 14, 440 dp), south to the map's edge
BROOK = [(14, 440), (38, 492), (30, 548), (-8, 606), (-34, 680), (-26, 760), (-58, 850), (-104, 950), (-150, 1060),
         (-170, 1150)]
FARM = (70, -330)  # dp, the yard hint (the model put the farmstead about 120 dp higher, near 80, -450)
FARM_TRACK = [(70, -330), (40, -250), (60, -170), (40, -100), (60, -40)]  # down to the island's north path


def px(p):
    return ((p[0] - BOX[0]) * K, (p[1] - BOX[1]) * K)


def line_mask(pts, half_w, shape):
    return W62.mask_of(lambda d: d.line([px(p) for p in pts], fill=255, width=int(2 * half_w * K), joint="curve"), shape)


def heath():
    return np.asarray(Image.open(W62.WORK / "h_world.png").convert("RGB"), float)


def stream_hint(img):
    """The island's stream (land-l12, inside the engine's course, dilated) laid in, lifted to a grey-blue water."""
    rgb, s = W50.stream_course(4)
    big = lambda a: np.asarray(Image.fromarray(a).resize((BOX[2] * K, BOX[3] * K), Image.LANCZOS))
    s2 = big((s * 255).astype(np.uint8)) > 127
    col = big(np.clip(rgb, 0, 255).astype(np.uint8)).astype(float)
    water = col * 0.6 + np.array([96, 112, 118.0]) * 0.7
    img = img.copy()
    img[s2] = water[s2]
    return img


def prep():
    WORK.mkdir(parents=True, exist_ok=True)
    img = stream_hint(heath())
    shape = img.shape[:2]
    b = nd.gaussian_filter(line_mask(BROOK, 6, shape).astype(float), 2)[..., None]
    img = img * (1 - b) + np.array([104, 118, 120.0]) * b
    t = nd.gaussian_filter(line_mask(FARM_TRACK, 4, shape).astype(float), 2)[..., None]
    img = img * (1 - t) + np.array([150, 132, 100.0]) * t
    yy, xx = np.ogrid[: shape[0], : shape[1]]
    X, Y = px(FARM)
    yard = ((xx - X) / (46 * K)) ** 2 + ((yy - Y) / (26 * K)) ** 2 <= 1
    y = nd.gaussian_filter(yard.astype(float), 4)[..., None]
    img = img * (1 - y) + np.array([156, 136, 104.0]) * y
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(WORK / "hint_world.png")
    for half, (y0, h) in HALF.items():
        c = np.clip(img[(y0 - BOX[1]) * K : (y0 - BOX[1] + h) * K], 0, 255).astype(np.uint8)
        Image.fromarray(c).save(WORK / f"f_{half}_hint.png")
        Image.fromarray(c).resize(SEND, Image.LANCZOS).save(WORK / f"f_{half}_in.png")
    print("prep", img.shape)


STYLE = ("Hand-painted gouache in the manner of a Franco-Belgian comic background, seen from above at an angle (an "
         "isometric view, the top of the picture is farther away), soft light from the upper left; crisp and detailed "
         "like the village it surrounds but calmer: a muted, desaturated palette of olive, moss, khaki, ochre and umber, "
         "no saturated green, no pure yellow. Everything is seen from far away and is small: a tree crown is about one "
         "fiftieth of the picture's width. No building other than the one farmstead, no person, no animal, no text, no "
         "border, no vignette, no haze.")
FARM_PROMPT = (
    "Image 1 is wild heath and mixed woods around a village; the soft middle is where the village will be laid later. "
    "A generation later the villagers have cleared much of the open heath into farmland. Paint that farmland, keeping "
    "the lie of the land of image 1. The fields are an irregular old patchwork that follows the land, never a grid: "
    "fields of very different sizes and shapes (long narrow strips, wedges, rounded closes, a few large fields and many "
    "small ones), each turned its own way, their edges curving, bounded by winding hedgerows of shrubs and small trees "
    "and by grassy tracks that bend round them. Every field has its own surface: ploughed earth with strong furrows "
    "(dark troughs and pale ridges, clearly readable), young crops in fine green rows, rough grazing pasture, two or "
    "three fallow plots gone to weeds; the two small fallow plots behind wattle fences at the top stay as they are. "
    "Keep most of the woods of image 1 where they are, every group different: round oaks, pale birches, dark pines and "
    "spruces, hollies, undergrowth, bracken and saplings at their foot; no two clumps alike. The stream keeps exactly "
    "its course across the whole picture as clear, lit water reflecting the pale sky: grey-blue with soft light "
    "ripples, white foam round a few stones, earth banks with reeds and grass, and one shallow pebble ford where a "
    "track crosses it. The smaller brook drawn at the bottom middle keeps its course to the bottom edge, the same lit "
    "water, narrower. At the pale oval near the top middle, one small farmstead seen from far away: a farmhouse, a barn "
    "and a shed with grey and thatched roofs round a beaten-earth yard with a haystack and a cart, and the pale track "
    "drawn from it winding down between the fields toward the village. In the soft middle simply carry the fields, "
    "the stream and the brook on. " + STYLE)
RIPE_PROMPT = (
    "Image 1 is farmland around a village in early summer. Show the same land at harvest time, a season later. Keep "
    "exactly everything that is not a cultivated field: the hedgerows, tracks, woods and trees, the stream and the "
    "brook with their lit water, the farmstead and the fallow plots stay identical, same place, same size. The "
    "cultivated fields ripen, each its own way: wheat and barley in several different golds (pale straw, honey, a "
    "dusty bronze, a greener late field), each with fine rows in its own direction; some freshly ploughed brown earth "
    "with strong, readable furrows; one or two cut stubble fields with round haystacks; the pastures stay green-olive "
    "with a few grazing tracks. The gold is calm and dusty, quieter than the village, never bright yellow. " + STYLE)


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def call(out, prompt, src, size):
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.3 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    t = time.time()
    O.call(out, prompt, [src], f"{size[0]}x{size[1]}", "high", "low")
    print(json.dumps({"out": out.name, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def paint(kind, half, c):
    src = WORK / (f"f_{half}_in.png" if kind == "farm" else f"f_{half}_farm_send.png")
    call(WORK / f"f_{half}_{kind}_c{c}.png", FARM_PROMPT if kind == "farm" else RIPE_PROMPT, src, SEND)


def keep(kind, half, c):
    ref = np.asarray(Image.open(WORK / (f"f_{half}_hint.png" if kind == "farm" else f"f_{half}_farm.png")).convert("RGB"),
                     float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"f_{half}_{kind}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = F55.register(ref, cand)
    if kind == "farm":  # half way to the heath's mean colour, so the island's rim meets the same land; own contrast
        for ch in range(3):
            cand[..., ch] += (ref[..., ch].mean() - cand[..., ch].mean()) * 0.5
    out = np.clip(cand, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(WORK / f"f_{half}_{kind}.png")
    if kind == "farm":
        Image.fromarray(out).resize(SEND, Image.LANCZOS).save(WORK / f"f_{half}_farm_send.png")
    print("kept", kind, half, c)


def world(kind):
    """The halves of `kind` cross-faded, faded into the old rows 0 and 3 (the era's mosaic) over EDGE dp."""
    f = WORK / f"world_{kind}.png"
    if f.exists():
        return np.asarray(Image.open(f).convert("RGB"), float)
    w, h = BOX[2] * K, BOX[3] * K
    out, wt = np.zeros((h, w, 3)), np.zeros((h, 1, 1))
    for half, (y0, hh) in HALF.items():
        img = np.asarray(Image.open(WORK / f"f_{half}_{kind}.png").convert("RGB"), float)
        r0, ov = (y0 - BOX[1]) * K, 100 * K
        ramp = np.ones(hh * K)
        if half == "top":
            ramp[-ov:] = np.linspace(1, 0, ov)
        else:
            ramp[:ov] = np.linspace(0, 1, ov)
        out[r0 : r0 + hh * K] += img * ramp[:, None, None]
        wt[r0 : r0 + hh * K, 0, 0] += ramp
    out /= np.maximum(wt, 1e-6)
    old = np.asarray(Image.fromarray(W50.mosaic(".t4-8" if kind == "farm" else ".t7-12").astype(np.uint8)).resize(
        (w, h), Image.LANCZOS), float)
    yy = np.arange(h) / K
    edge = np.clip(np.minimum(yy, BOX[3] - yy) / EDGE, 0, 1)[:, None, None]
    out = out * edge + old * (1 - edge)
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(f)
    return out


# ---- levels 4 and 5: the fields come one ring at a time ----------------------------------------------------------
# polygons in dp, drawn on view_farm.jpg (WORK); a field's edge follows its hedge, the mask is feathered FEATHER dp
FIELDS4 = [  # the farmstead, its track and the first fields round it, north of the stream (the bank stays heath)
    [(-20, -520), (200, -520), (180, -380), (160, -250), (100, -130), (50, -60), (0, -90), (20, -250)],
    [(-210, -330), (0, -330), (20, -180), (-40, -110), (-210, -150)],
]
FIELDS5 = [  # east of the track, the west fields, and the fields south-east of the village
    [(150, -320), (340, -340), (340, -200), (160, -70), (90, -100), (150, -240)],
    [(-460, -260), (-210, -330), (-210, -150), (-330, -60), (-460, -100)],
    [(90, 380), (400, 360), (420, 560), (90, 560)],
]
FEATHER = 8


def fields_mask(polys, shape):
    m = W62.mask_of(lambda d: [d.polygon([px(p) for p in poly], fill=255) for poly in polys], shape)
    return nd.gaussian_filter(m.astype(float), FEATHER * K / 2)


def level_world(n):
    if n >= 6:
        return world("farm")
    polys = FIELDS4 + (FIELDS5 if n == 5 else [])
    s = fields_mask(polys, (BOX[3] * K, BOX[2] * K))[..., None]
    return heath() * (1 - s) + world("farm") * s


# ---- spot edits on the ripe land (G8L-62's road and hamlets, redone) ------------------------------------------------

def spot_base(name):
    return world("ripe") if name == "road" else with_road()


def spot_prep(name):
    W62.WORK = WORK
    base = spot_base(name)
    if name == "road":
        m = nd.gaussian_filter(W62.road_mask(base.shape[:2], 7).astype(float), 2)[..., None]
        base = base * (1 - m) + np.array([150, 138, 112.0]) * m
    ys, xs = W62.spot_slice(name)
    c = np.clip(base[ys, xs], 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"s_{name}_hint.png")
    Image.fromarray(c).resize(W62.SPOTS[name][1], Image.LANCZOS).save(WORK / f"s_{name}_in.png")
    print("spot prep", name, c.shape)


def with_road():
    W62.WORK = WORK
    img, _ = W62.paste_spot(world("ripe"), "road", feather=6)
    return img


def hamlets():
    W62.WORK = WORK
    img = with_road()
    for n in W62.HAMLETS:
        img, _ = W62.paste_spot(img, n)
    return img


# ---- tiles ---------------------------------------------------------------------------------------------------------

def write(img, variant, tiles, how, prov):
    tag = "; G8L-66 (docs/architecture/engine/g8-look/tracks/g8l-66/world66.py)"
    for t in tiles:
        tx, ty = W50.TILES[t]
        tw, th = Image.open(SOL / f"{t}.webp").size
        x0, y0 = (tx - BOX[0]) * K, (ty - BOX[1]) * K
        crop = np.clip(img[y0 : y0 + W50.TILE_DP[1] * K, x0 : x0 + W50.TILE_DP[0] * K], 0, 255).astype(np.uint8)
        name = f"{t}{variant}"
        Image.fromarray(crop).resize((tw, th), Image.LANCZOS).save(SOL / f"{name}.webp", "WEBP", quality=86, method=6)
        key = f"assets/images/village/iso/sol/{name}.webp"
        e = dict(prov.get(key) or prov[f"assets/images/village/iso/sol/{t}.webp"])
        e["how"] = e["how"].split(tag)[0] + tag + ": " + how
        if "G8L-66" not in e["model"]:
            e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-66)"
        prov[key] = e
        print("wrote", name)


def tiles():
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    all6 = list(W50.TILES)
    base = ("the farmland grown out of the heath of levels 1 to 3 (G8L-62's world): two overlapping halves repainted "
            "at about 1.7 px per dp by OpenAI gpt-image-2.6-sunburst (prompt FARM_PROMPT there), irregular fields, "
            "the heath's woods kept, the stream lit with banks and a ford, the basin's brook, one farmstead; "
            "registered, mean colour half fitted, cross-faded, faded into rows 0 and 3 over 60 dp")
    write(level_world(4), ".t4", all6, "level 4: the heath with " + base + " pasted in the nearest fields only "
          f"(FIELDS4, feathered {FEATHER} dp), WebP q86", prov)
    write(level_world(5), ".t5", all6, "level 5: the heath with " + base + " pasted in more fields (FIELDS4 and "
          f"FIELDS5, feathered {FEATHER} dp), WebP q86", prov)
    write(world("farm"), ".t4-8", all6, "levels 6 on: " + base + ", WebP q86", prov)
    write(world("ripe"), ".t7-12", all6, "levels 7 on: " + base + "; each half then edited ripe (prompt RIPE_PROMPT "
          "there), registered, WebP q86", prov)
    write(with_road(), ".v10", ["terrain_20", "terrain_21"], "levels 10 on: the ripe farmland with the paved road "
          "from the high road's bridge, one crop edit (world62.py's road prompt) pasted under the road's mask "
          "feathered 6 dp, WebP q86", prov)
    write(hamlets(), ".v11", ["terrain_11", "terrain_12", "terrain_21"], "levels 11 on: .v10 with three hamlets, "
          "one crop edit each (world62.py's hamlet prompt) pasted under an ellipse feathered 10 dp, WebP q86", prov)
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    W62.register_variant(all6, ".t4", 4)
    W62.register_variant(all6, ".t5", 5)
    lp = ROOT / "content/village/map/layout.json"
    text = lp.read_text()
    for t in all6:  # the whole farmland from 6 now
        text = text.replace(f'{{ "fromLevel": 4, "art": "{t}.t4-8" }}', f'{{ "fromLevel": 6, "art": "{t}.t4-8" }}')
    lp.write_text(text)


def view():
    for kind in ("farm", "ripe"):
        if (WORK / f"f_top_{kind}.png").exists() and (WORK / f"f_bottom_{kind}.png").exists():
            img = world(kind)
            v = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((BOX[2] // 2, BOX[3] // 2))
            d = ImageDraw.Draw(v)
            for x in range(-900, 841, 100):
                d.line([((x - BOX[0]) / 2, 0), ((x - BOX[0]) / 2, 8)], fill=(255, 0, 0))
                d.text(((x - BOX[0]) / 2 + 2, 2), str(x), fill=(255, 255, 255))
            for y in range(-800, 1145, 100):
                d.line([(0, (y - BOX[1]) / 2), (8, (y - BOX[1]) / 2)], fill=(255, 0, 0))
                d.text((10, (y - BOX[1]) / 2), str(y), fill=(255, 255, 255))
            for polys, col in ((FIELDS4, (255, 255, 0)), (FIELDS5, (0, 255, 255))):
                for poly in polys:
                    d.polygon([((x - BOX[0]) / 2, (y - BOX[1]) / 2) for x, y in poly], outline=col)
            v.save(WORK / f"view_{kind}.jpg", quality=85)
    for n in (4, 5):
        if FIELDS4:
            Image.fromarray(np.clip(level_world(n), 0, 255).astype(np.uint8)).resize((BOX[2] // 2, BOX[3] // 2)).save(
                WORK / f"view_l{n}.jpg", quality=85)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "spot":
        W62.WORK = WORK
        n = a[2]
        {"prep": lambda: spot_prep(n),
         "paint": lambda: call(WORK / f"s_{n}_c{a[3]}.png", W62.PROMPTS[n.split("_")[0]], WORK / f"s_{n}_in.png",
                               W62.SPOTS[n][1]),
         "keep": lambda: W62.spot_keep(n, int(a[3]))}[a[1]]()
    else:
        {"prep": prep, "paint": lambda: paint(a[1], a[2], int(a[3])), "keep": lambda: keep(a[1], a[2], int(a[3])),
         "view": view, "tiles": tiles}[a[0]]()
