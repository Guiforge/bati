"""G8L-84 on the world tiles (rows 1 and 2, world50.BOX at K = 2 px per dp), over G8L-80's world80.py:

    8 on    the market at full strength (MARKET84, one crop edit of G8L-80's market as it ships: three stall shapes,
            contact shadows, the ground darker), then pre-compensated for the off-island push-back the bake lays on
            every world tile (decor-recede.ts CALM.back keeps 0.78 of the local contrast and 0.72 of the saturation):
            inside the market only, its detail x DETAIL and saturation x SAT; its median value MARKET_EARTH of the
            old market's
    9 on    the orchards a step closer: tree shadows darker (SHADE) and fruit warmer (FRUIT), under the orchard mask,
            no tree added

    U=/tmp/g8l80/py/run
    $U world84.py spot prep|paint|keep <name> [<c>]   # market84
    $U world84.py tiles                               # tiles, art.json, layout.json, provenance
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common84 as C84  # noqa: E402
import world80 as W80  # noqa: E402

C, WORK, W76, W = C84.C, C84.WORK, W80.W76, W80.W
BOX, K, SHAPE = W80.BOX, W80.K, W80.SHAPE

SPOTS = {"market84": ((0, 280, 440, 280), (1536, 976))}
PROMPTS = {
    "market84": (
        "Image 1 is a small country market outside a walled town, seen from far above at an angle, on a patch of "
        "trodden earth below the road, with fields round it. It looks washed out, like a faded print: make the same "
        "market solid and present, at full strength. Keep every stall roughly where it stands, but give the stalls "
        "three different shapes, mixed: open trestle tables under a flat cloth awning on four poles, small booths "
        "with a short peaked cloth roof, and hand carts with a hooped cloth cover; awnings in faded madder red, warm "
        "ochre, muted slate blue and cream, aucun animal ni emblème, tissu uni (plain cloth, no stripes, no pattern, "
        "no sign). Every stall, crate, barrel, cart and person stands on the ground with a short soft dark contact "
        "shadow toward the lower right. The trodden earth is darker, a damp mid brown, never pale beige, with darker "
        "worn patches, straw and hoof marks; the earth path from the market's left end to the stone bridge stays. "
        "Everything stays low, flat and simpler than a town building: no stall taller than it is wide, no tent, no "
        "house, no tower. The road, the bridge, the brook, the grass and the fields around stay exactly as they are. "
        + W80.KEEP + " " + W80.NOTHING),
}

MARKET_DETAIL, MARKET_SAT, MARKET_EARTH = 1.22, 1.3, 0.85
ORCH_SHADE, ORCH_FRUIT = 0.72, 1.35


def paste84(img, name, m, f):
    W76.WORK = WORK
    W76.SPOTS.update(SPOTS)
    return W76.paste(img, name, m, f)


def compensate(img, m, detail, sat, earth):
    """Inside m (feathered): local contrast x detail over a 4 dp blur, saturation x sat, the pale earth x earth."""
    s = W76.feather(m, 4)[..., None]
    base = nd.uniform_filter(img, (8 * K + 1, 8 * K + 1, 1))
    out = base + (img - base) * detail
    g = out.mean(-1, keepdims=True)
    out = g + (out - g) * sat
    lum = img.mean(-1, keepdims=True)
    out = out * (1 - (1 - earth) * np.clip((lum - 95) / 35, 0, 1))
    return img * (1 - s) + out * s


def market84(img):
    old = W80.market(img)
    m = W80.market_mask()
    out = paste84(old, "market84", m, 6)
    # the repaint came at 0.67 of the old value; its median brought to MARKET_EARTH of the old market's
    k = MARKET_EARTH * np.median(old.mean(-1)[m]) / np.median(out.mean(-1)[m])
    s = W76.feather(m, 4)[..., None]
    out = out * (1 - s) + out * k * s
    return compensate(out, m, MARKET_DETAIL, MARKET_SAT, 1.0)


def spot_base(name):
    return W80.market(W80.seven())


def crop_of(img, name):
    (x, y, w, h), _ = SPOTS[name]
    return img[(y - BOX[1]) * K : (y - BOX[1] + h) * K, (x - BOX[0]) * K : (x - BOX[0] + w) * K]


def spot_prep(name):
    img = W76.land_over(spot_base(name), 8)
    c = np.clip(crop_of(img, name), 0, 255).astype(np.uint8)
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


_ORCH = {}


def orchard_mask():
    """world80's orchard paste mask: where its edit differs from its input, within 24 dp of the washed fields."""
    if "m" not in _ORCH:
        near = nd.binary_dilation(W76.poly_mask(W76.ORCHARDS), iterations=24 * K)
        _ORCH["m"] = W80.changed("orchard", W80.market(W80.seven())) & near
    return _ORCH["m"]


def orchard84(img):
    """The orchards a step closer: what is darker than its 3 dp surroundings (crowns' shade, cast shadows) x SHADE,
    the warm fruit and the pale blossom pushed to ripe red and gold (FRUIT), inside the orchard mask only."""
    m = W76.feather(orchard_mask(), 2)[..., None]
    lum = img.mean(-1, keepdims=True)
    loc = nd.gaussian_filter(lum, (3 * K, 3 * K, 0))
    dark = np.clip((loc - lum) / 18, 0, 1)
    out = img * (1 - (1 - ORCH_SHADE) * dark)
    r, g, b = img[..., 0:1], img[..., 1:2], img[..., 2:3]
    warm = np.clip((r - g - 6) / 20, 0, 1)  # red and gold fruit
    pale = np.clip((lum - loc - 20) / 25, 0, 1) * np.clip(1 - (np.max(img, -1, keepdims=True) - np.min(img, -1, keepdims=True)) / 60, 0, 1)
    grey = out.mean(-1, keepdims=True)
    out = out * (1 - warm) + (grey + (out - grey) * ORCH_FRUIT) * warm
    out = out * (1 - pale * 0.6) + (lum * np.array([1.05, 0.72, 0.5])) * pale * 0.6  # blossom to fruit
    return img * (1 - m) + out * m


def variants():
    """{variant: (image, tiles)}: the variants this task changes (world80's .t4-8 and .t7-12 are untouched)."""
    s7 = W80.seven()
    v8 = market84(s7)
    v10 = orchard84(W80.orchard(market84(W80.road(s7))))
    return {
        ".v8": (v8, ["terrain_21", "terrain_22"]),
        ".v9": (orchard84(W80.orchard(v8)), ["terrain_11"]),
        ".v10": (v10, ["terrain_20", "terrain_21"]),
        ".v11": (W76.hamlet_small(v10), ["terrain_11", "terrain_12", "terrain_21"]),
    }


HOW = {
    ".v8": W80.HOW[".v8"] + "; G8L-84: the market repainted at full strength (three stall shapes, contact shadows, "
           f"darker earth; one crop edit, prompt market84 there), its median value {MARKET_EARTH} of G8L-80's, its "
           f"detail x{MARKET_DETAIL} and saturation x{MARKET_SAT} against the bake's off-island push-back",
    ".v9": W80.HOW[".v9"] + f"; G8L-84: the orchards' shade x{ORCH_SHADE}, fruit saturation x{ORCH_FRUIT}, blossom "
           "turned to fruit",
    ".v10": W80.HOW[".v10"] + "; G8L-84: the market and orchards as .v8 and .v9",
    ".v11": W80.HOW[".v11"] + "; G8L-84: the market and orchards as .v8 and .v9",
}


def tiles():
    prov_path = C.ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    W76.HOW.update(HOW)
    W76.COMMON = W76.COMMON + "; G8L-80 (world80.py); G8L-84 (docs/architecture/engine/g8-look/tracks/g8l-84/world84.py)"
    for v, (img, ts) in variants().items():
        W76.write(img, v, ts, prov)
        for t in ts:
            e = prov[f"assets/images/village/iso/sol/{t}{v}.webp"]
            if "G8L-84" not in e["model"]:
                e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-84)"
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


def view(name, x, y, w, h, out):
    img = dict((k, v[0]) for k, v in variants().items())[name]
    C.grid_view(img, (x, y, w, h), (BOX[0], BOX[1]), K, out, 50, 1.0)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "spot":
        n = a[2]
        {"prep": lambda: spot_prep(n),
         "paint": lambda: C84.call(WORK / f"s_{n}_c{a[3]}.png", PROMPTS[n], WORK / f"s_{n}_in.png", SPOTS[n][1]),
         "keep": lambda: spot_keep(n, int(a[3]))}[a[1]]()
    elif a[0] == "tiles":
        tiles()
    elif a[0] == "view":
        view(a[1], *map(int, a[2:6]), a[6])
