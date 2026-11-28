"""G8L-62: the countryside at both ends of the climb (world tiles, rows 1 and 2, BOX of world50.py).

Levels 1 to 3 (the era's tiles, no suffix). G8L-50's ring left a flat khaki woodland floor painted at 1 px per dp with
dark blots: the "dead band" above and below the island. Both halves are repainted by OpenAI gpt-image-2.6-sunburst at
~1.7 px per dp from that layout (fields55.py's method): a varied heath with mixed woods (oak, birch, pine, holly,
undergrowth, bracken, heather), and two small fallow plots behind wattle fences at the top, where the fields of level 4
will be. Level 3 adds a third plot at the bottom (`.t3` on the tile that holds it): one crop edit pasted under a mask.

Levels 10 to 12 (the ripe tiles `.t7-12`):
    .v10  the road from the high road's bridge paved and carried across the fields to the map's edge (one crop edit)
    .v11  two hamlets in the top fields and one on the east side, chimneys smoking (one crop edit each), on .v10's land

Every edit outside the era-1 repaint is pasted under its own feathered mask only, so the land stays one land.

    U="uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I"
    $U world62.py heath prep | paint <half> <c> | keep <half> <c> | cut
    $U world62.py spot prep <name> | paint <name> <c> | keep <name> <c>     # name: plot3, road, hamlet_a, hamlet_b, hamlet_c
    $U world62.py tiles                                                     # .t3, .v10, .v11 tiles, art.json, layout.json, provenance
"""
import json, pathlib, re, sys, time

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-50"), str(HERE.parent / "g8l-55")]
import world50 as W50  # noqa: E402
import fields55 as F55  # noqa: E402

ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-62"
SOL = ROOT / "assets/images/village/iso/sol"
BOX = W50.BOX
K = 2
HALF = F55.HALF
SEND = F55.SEND
SESSION, CAP = "g8l-62", 4.0
LEDGER = HERE / "ledger.jsonl"
EDGE = 60

# fallow plots (dp centre, half extent along each grid axis in cells): 1 and 2 from level 1, 3 from level 3
PLOTS = {"plot1": ((-170, -330), (2.2, 1.4)), "plot2": ((240, -290), (1.6, 2.2)),
         # the two the opening frames of 1 to 3 show (above the stream), and level 3's (below the camp)
         "plot1b": ((-60, -95), (1.6, 1.1)), "plot2b": ((150, -85), (1.1, 1.5)), "plot3": ((60, 385), (1.8, 1.3))}
ROAD = [(-30, 448), (-150, 482), (-330, 506), (-520, 560), (-700, 636), (-940, 716)]  # dp, from the bridge's foot west
# inside the opening frame at 11 and 12 (about x -291..347, y -465..469 dp): two in the fields above the town, one below
HAMLETS = {"hamlet_a": (-170, -370), "hamlet_b": (210, -400), "hamlet_c": (190, 450)}
# each spot edit: its crop (x, y, w, h dp) and its model size
SPOTS = {
    "plot1b": ((-240, -215, 360, 240), (1440, 960)),
    "plot2b": ((-30, -205, 360, 240), (1440, 960)),
    "plot3": ((-120, 265, 360, 240), (1440, 960)),
    "road": ((-930, 380, 990, 420), (2048, 864)),
    **{k: ((c[0] - 180, c[1] - 120, 360, 240), (1440, 960)) for k, c in HAMLETS.items()},
}

KEEP_ALL = ("Keep everything else exactly as it is, same place and size; same camera, scale, framing and soft light from "
            "the upper left; the same muted, desaturated palette and calm low contrast; hand-painted gouache in the "
            "manner of a Franco-Belgian comic background, seen from above at an angle (isometric). No person, no "
            "animal, no text, no border.")
HEATH = (
    "Image 1 is the wild land around a small clearing in a forest, seen from above at an angle (an isometric view, the "
    "top of the picture is farther away), painted blurry at a low resolution; the soft blank middle is where the "
    "clearing will be laid later. Repaint it as a sharp, finely detailed hand-painted gouache illustration in the "
    "manner of a Franco-Belgian comic background, keeping the layout of image 1 (the stream's course, the darker wooded "
    "masses and the paler open ground stay where they are). The open ground is a varied heath: rough grass in several "
    "greens and ochres, patches of heather, bracken and gorse, a few grey boulders, small bushes, a faint deer track. "
    "The darker masses are mixed woods, every clump different: round oaks, pale birches, dark pines and spruces, "
    "hollies, young saplings at the edges, undergrowth and ferns beneath, a fallen trunk here and there; no two trees "
    "alike, no repeated clump. Everything is seen from far away, so it is small: a single tree crown is about one fiftieth "
    "of the picture's width, a wood is a cluster of dozens of small trees, never a few giant ones. The small pale brown diamond-shaped patches are small fallow plots: rough turned earth "
    "with weeds and a few stones, each closed by a low woven wattle fence of hazel withies; keep each one exactly where "
    "it is and at its size. The stream keeps exactly its course with earth banks and reeds. In the soft blank middle "
    "simply carry the heath on. Muted, desaturated palette of olive, moss, khaki, umber and grey-green, soft light from "
    "the upper left, no saturated green, no yellow, no building, no road, no person, no animal, no text, no border, no "
    "vignette, no haze.")
PROMPTS = {
    "plot": ("Image 1 is a patch of heath and woodland seen from above at an angle. The small pale brown diamond-shaped "
              "patch in the middle becomes a small fallow plot: rough turned earth with weeds and a few stones, closed by "
              "a low woven wattle fence of hazel withies, exactly at its place and size. " + KEEP_ALL),
    "road": ("Image 1 is farmland around a town, seen from above at an angle. The pale band crossing it from the right "
             "edge to the left edge is a road leaving the town: paint it as an old paved road of worn grey cobbles, "
             "about as wide as the band, with a thin kerb and grassy earth verges, passing through gaps in the "
             "hedgerows, keeping exactly the band's course. Everything else stays: the fields, hedgerows, trees and "
             "haystacks. " + KEEP_ALL),
    "hamlet": ("Image 1 is farmland seen from above at an angle, the top of the picture farther away. In the middle of "
               "it, paint a small hamlet: four or five small cottages with thatched and grey slate roofs round a little "
               "yard, a vegetable garden, a low dry-stone wall, a haystack, and thin pale smoke rising from two "
               "chimneys; small and calm at this distance, the cottages each about a tenth of the picture's width, "
               "a short dirt track leading out of it to the nearest field edge. The fields and hedgerows around stay. "
               + KEEP_ALL),
}


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def oai():
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    return O


def call(out, prompt, src, size):
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.3 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    t = time.time()
    oai().call(out, prompt, [src], f"{size[0]}x{size[1]}", "high", "low")
    print(json.dumps({"out": out.name, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def grid_poly(c, ext):
    """The diamond of a plot (dp), ext cells along the grid's two axes, as world px at K."""
    cx, cy = c
    ax, ay = np.array([24, 12.0]), np.array([-24, 12.0])  # +gx and +gy in dp
    pts = [np.array([cx, cy]) + sx * ext[0] * ax + sy * ext[1] * ay for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return [((p[0] - BOX[0]) * K, (p[1] - BOX[1]) * K) for p in pts]


def mask_of(draw, shape):
    im = Image.new("L", (shape[1], shape[0]), 0)
    draw(ImageDraw.Draw(im))
    return np.asarray(im) > 127


def plot_mask(names, shape):
    return mask_of(lambda d: [d.polygon(grid_poly(*PLOTS[n]), fill=255) for n in names], shape)


def hint_plots(img, names):
    m = plot_mask(names, img.shape[:2])
    s = nd.gaussian_filter(m.astype(float), 2)[..., None]
    earth = np.array([128, 104, 74.0])
    return img * (1 - s) + earth * s


# ---- era 1: the heath --------------------------------------------------------------------------------------------

def heath_prep():
    WORK.mkdir(parents=True, exist_ok=True)
    full = np.asarray(Image.fromarray(W50.mosaic("").astype(np.uint8)).resize((BOX[2] * K, BOX[3] * K), Image.LANCZOS),
                      float)
    al = [np.asarray(Image.fromarray((W50.land(n)[..., 3] > 127).astype(np.uint8) * 255).resize(
        (BOX[2] * K, BOX[3] * K), Image.NEAREST)) > 127 for n in range(1, 4)]
    inner = nd.binary_erosion(np.logical_and.reduce(al), iterations=24)
    keep = (~inner).astype(float)
    fill = full.reshape(-1, 3)[keep.ravel() > 0].mean(0) * np.ones_like(full)
    for sig in (400, 160, 60):
        den = nd.gaussian_filter(keep, sig)[..., None]
        f = nd.gaussian_filter(full * keep[..., None], (sig, sig, 0)) / np.maximum(den, 1e-6)
        t = np.clip(den / 0.1, 0, 1)
        fill = f * t + fill * (1 - t)
    s = nd.gaussian_filter(inner.astype(float), 12)[..., None]
    hint = full * (1 - s) + fill * s
    hint = hint_plots(hint, ["plot1", "plot2"])
    Image.fromarray(np.clip(hint, 0, 255).astype(np.uint8)).save(WORK / "h_full_hint.png")
    for half, (y0, h) in HALF.items():
        c = hint[(y0 - BOX[1]) * K : (y0 - BOX[1] + h) * K]
        Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(WORK / f"h_{half}_hint.png")
        Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize(SEND, Image.LANCZOS).save(WORK / f"h_{half}_in.png")
    print("heath prep, blank share", round(float(inner.mean()), 3))


def heath_keep(half, c):
    ref = np.asarray(Image.open(WORK / f"h_{half}_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"h_{half}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = F55.register(ref, cand)
    # the old tiles' mean colour (the island's rim and the haze meet the same land), the new painting's own contrast
    for ch in range(3):
        cand[..., ch] += (ref[..., ch].mean() - cand[..., ch].mean()) * 0.5
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"h_{half}.png")
    print("kept heath", half, c)


def assemble(prefix):
    w, h = BOX[2] * K, BOX[3] * K
    out, wt = np.zeros((h, w, 3)), np.zeros((h, 1, 1))
    for half, (y0, hh) in HALF.items():
        img = np.asarray(Image.open(WORK / f"{prefix}_{half}.png").convert("RGB"), float)
        r0, ov = (y0 - BOX[1]) * K, 100 * K
        ramp = np.ones(hh * K)
        if half == "top":
            ramp[-ov:] = np.linspace(1, 0, ov)
        else:
            ramp[:ov] = np.linspace(0, 1, ov)
        out[r0 : r0 + hh * K] += img * ramp[:, None, None]
        wt[r0 : r0 + hh * K, 0, 0] += ramp
    return out / np.maximum(wt, 1e-6)


def heath_world():
    """The era-1 world at K px per dp, the halves cross-faded and faded into rows 0 and 3 (cached on disk)."""
    f = WORK / "h_world.png"
    if f.exists():
        return np.asarray(Image.open(f).convert("RGB"), float)
    bw, bh = BOX[2], BOX[3]
    old = np.asarray(Image.fromarray(W50.mosaic("").astype(np.uint8)).resize((bw * K, bh * K), Image.LANCZOS), float)
    yy = np.arange(bh * K) / K
    edge = np.clip(np.minimum(yy, bh - yy) / EDGE, 0, 1)[:, None, None]
    img = assemble("h") * edge + old * (1 - edge)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f)
    return img


def ripe_world():
    """The `.t7-12` world at K px per dp, from the shipped tiles."""
    bw, bh = BOX[2], BOX[3]
    out = np.zeros((bh * K, bw * K, 3))
    for t, (tx, ty) in W50.TILES.items():
        img = Image.open(SOL / f"{t}.t7-12.webp").convert("RGB").resize((W50.TILE_DP[0] * K, W50.TILE_DP[1] * K),
                                                                           Image.LANCZOS)
        x0, y0 = (tx - BOX[0]) * K, (ty - BOX[1]) * K
        a = np.asarray(img, float)
        hh, ww = min(a.shape[0], out.shape[0] - y0), min(a.shape[1], out.shape[1] - x0)
        out[y0 : y0 + hh, x0 : x0 + ww] = a[:hh, :ww]
    return out


# ---- spot edits ----------------------------------------------------------------------------------------------------

def road_mask(shape, half_w):
    pts = [((x - BOX[0]) * K, (y - BOX[1]) * K) for x, y in ROAD]
    return mask_of(lambda d: d.line(pts, fill=255, width=int(2 * half_w * K), joint="curve"), shape)


def spot_slice(name):
    (x, y, w, h), _ = SPOTS[name]
    return slice((y - BOX[1]) * K, (y - BOX[1] + h) * K), slice((x - BOX[0]) * K, (x - BOX[0] + w) * K)


def spot_base(name):
    return heath_world() if name.startswith("plot") else ripe_world() if name == "road" else with_road()


def spot_prep(name):
    base = spot_base(name)
    if name.startswith("plot"):
        base = hint_plots(base, [name])
    elif name == "road":
        m = nd.gaussian_filter(road_mask(base.shape[:2], 7).astype(float), 2)[..., None]
        base = base * (1 - m) + np.array([150, 138, 112.0]) * m
    ys, xs = spot_slice(name)
    c = np.clip(base[ys, xs], 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"s_{name}_hint.png")
    Image.fromarray(c).resize(SPOTS[name][1], Image.LANCZOS).save(WORK / f"s_{name}_in.png")
    print("spot prep", name, c.shape)


def spot_keep(name, c):
    ref = np.asarray(Image.open(WORK / f"s_{name}_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"s_{name}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = F55.register(ref, cand)
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"s_{name}.png")
    print("kept spot", name, c)


def spot_mask(name, shape):
    if name.startswith("plot"):
        return nd.binary_dilation(plot_mask([name], shape), iterations=14 * K)
    if name == "road":
        return road_mask(shape, 20)
    cx, cy = HAMLETS[name]
    X, Y = (cx - BOX[0]) * K, (cy - BOX[1]) * K
    yy, xx = np.ogrid[: shape[0], : shape[1]]
    return ((xx - X) / (140 * K)) ** 2 + ((yy - Y) / (95 * K)) ** 2 <= 1


def paste_spot(base, name, feather=10):
    """The kept edit of `name` laid on `base` under its mask, feathered `feather` dp, colour matched on the ring."""
    m = spot_mask(name, base.shape[:2])
    ys, xs = spot_slice(name)
    full = base.copy()
    edit = np.asarray(Image.open(WORK / f"s_{name}.png").convert("RGB"), float)
    region = full[ys, xs]
    hh, ww = min(edit.shape[0], region.shape[0]), min(edit.shape[1], region.shape[1])
    ring = nd.binary_dilation(m[ys, xs][:hh, :ww], iterations=10 * K) & ~m[ys, xs][:hh, :ww]
    for ch in range(3):
        edit[:hh, :ww, ch] += region[:hh, :ww, ch][ring].mean() - edit[:hh, :ww, ch][ring].mean()
    full[ys, xs][:hh, :ww] = edit[:hh, :ww]
    inside = np.zeros(m.shape, bool)
    inside[ys, xs] = True
    m &= nd.binary_erosion(inside, iterations=feather * K)
    s = nd.gaussian_filter(m.astype(float), feather * K / 2)[..., None] * nd.binary_dilation(m, iterations=feather * K)[..., None]
    return base * (1 - s) + full * s, float(s.mean())


def with_road():
    img, share = paste_spot(ripe_world(), "road", feather=6)
    return img


# ---- tiles ---------------------------------------------------------------------------------------------------------

def write_tiles(img, variant, tiles, how, prov, model_add):
    for t in tiles:
        tx, ty = W50.TILES[t]
        src = SOL / f"{t}.webp"
        tw, th = Image.open(src).size
        x0, y0 = (tx - BOX[0]) * K, (ty - BOX[1]) * K
        crop = np.clip(img[y0 : y0 + W50.TILE_DP[1] * K, x0 : x0 + W50.TILE_DP[0] * K], 0, 255).astype(np.uint8)
        name = f"{t}{variant}"
        Image.fromarray(crop).resize((tw, th), Image.LANCZOS).save(SOL / f"{name}.webp", "WEBP", quality=86, method=6)
        base_key = f"assets/images/village/iso/sol/{t}{'' if variant in ('', '.t3') else '.t7-12'}.webp"
        e = dict(prov[base_key])
        tag = "; G8L-62 (docs/architecture/engine/g8-look/tracks/g8l-62/world62.py)"
        e["how"] = e["how"].split(tag)[0] + tag + ": " + how
        if "G8L-62" not in e["model"]:
            e["model"] += model_add
        prov[f"assets/images/village/iso/sol/{name}.webp"] = e
        print("wrote", name)


def register_variant(tiles, variant, from_level):
    """art.json world entries (day = .recul, night = .nuit, made by the bake) and the layout variant, by text."""
    ap = ROOT / "content/village/map/art.json"
    art = json.loads(ap.read_text())
    lp = ROOT / "content/village/map/layout.json"
    text = lp.read_text()
    for t in tiles:
        name = f"{t}{variant}"
        art["world"][name] = {"day": f"assets/images/village/iso/sol/{name}.recul.webp",
                              "night": f"assets/images/village/iso/sol/{name}.nuit.webp", "production": True}
        if f'"art": "{name}"' in text:
            continue
        # the tile's variants list: insert by fromLevel order
        start = text.index(f'"art": "{t}",')
        vs = text.index('"variants": [', start)
        end = text.index("]\n", vs)
        block = text[vs:end]
        lines = block.split("\n")
        entry = f'        {{ "fromLevel": {from_level}, "art": "{name}" }}'
        body = [l.rstrip(",") for l in lines[1:] if l.strip()]
        body.append(entry)
        body.sort(key=lambda l: (int(re.search(r'"fromLevel": (\d+)', l).group(1)), l))
        new = lines[0] + "\n" + ",\n".join(body) + "\n      "
        text = text[:vs] + new + text[end:]
    lp.write_text(text)
    art["world"] = dict(sorted(art["world"].items()))
    ap.write_text(json.dumps(art, indent=2, ensure_ascii=False) + "\n")


def tiles():
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    oa = " + OpenAI gpt-image-2.6-sunburst (G8L-62)"
    heath = heath_world()
    for n in ("plot1b", "plot2b"):
        heath, _ = paste_spot(heath, n)
    write_tiles(heath, "", list(W50.TILES), (
        "rows 1 and 2 repainted at about 1.7 px per dp in two overlapping halves (OpenAI gpt-image-2.6-sunburst, prompt "
        "HEATH there) from G8L-50's tiles as the layout: a varied heath with mixed woods and two fallow plots behind "
        "wattle fences, registered, mean colour fitted, cross-faded, faded into rows 0 and 3 over 60 dp; two more plots in the opening frame, one crop edit each (prompt plot there) pasted under its mask feathered 10 dp, WebP q86"),
        prov, oa)
    t3, _ = paste_spot(heath, "plot3")
    write_tiles(t3, ".t3", ["terrain_21"], (
        "level 3: the era's heath with a third fallow plot, one crop edit (prompt plot3 there) pasted under its "
        "mask feathered 10 dp, WebP q86"), prov, oa)
    road = with_road()
    write_tiles(road, ".v10", ["terrain_20", "terrain_21"], (
        "levels 10 on: the ripe fields with the road from the high road's bridge paved to the map's edge, one crop "
        "edit (prompt road there) pasted under the road's mask feathered 6 dp, WebP q86"), prov, oa)
    ham = road
    for n in HAMLETS:
        ham, _ = paste_spot(ham, n)
    write_tiles(ham, ".v11", ["terrain_11", "terrain_12", "terrain_21"], (
        "levels 11 on: the ripe fields and 10's paved road, with three hamlets, chimneys smoking, one crop edit "
        "each (prompt hamlet there) pasted under an ellipse feathered 10 dp, WebP q86"), prov, oa)
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    register_variant(["terrain_21"], ".t3", 3)
    register_variant(["terrain_20", "terrain_21"], ".v10", 10)
    register_variant(["terrain_11", "terrain_12", "terrain_21"], ".v11", 11)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "heath":
        {"prep": heath_prep,
         "paint": lambda: call(WORK / f"h_{a[2]}_c{a[3]}.png", HEATH, WORK / f"h_{a[2]}_in.png", SEND),
         "keep": lambda: heath_keep(a[2], int(a[3])),
         "cut": lambda: heath_world()}[a[1]]()
    elif a[0] == "spot":
        n = a[2]
        {"prep": lambda: spot_prep(n),
         "paint": lambda: call(WORK / f"s_{n}_c{a[3]}.png", PROMPTS["plot" if n.startswith("plot") else n.split("_")[0]], WORK / f"s_{n}_in.png",
                               SPOTS[n][1]),
         "keep": lambda: spot_keep(n, int(a[3]))}[a[1]]()
    elif a[0] == "tiles":
        tiles()
