"""G8L-62: the town-wide props of levels 11 and 12, painted once on one sheet by OpenAI gpt-image-2.6-sunburst (style
reference: the shipped lantern and the campfire mythic's banners), keyed off the dark ground it came on, laid on the decor
canvas (240 x 220, foot at 120, 212), night by famille_jour.nuit (no model call).

    etendard_1    a cloth banner on a tall pole (level 11: the rampart's towers and the gate)
    fanion_or_1   a small gilded pennant on a gilt rod (level 12: the tallest roofs, on each building's roof point)
    etendard_or_1 a tall gilded standard (level 12: the avenue's two gates)

Also `roofs`: the roof point of every stage of the buildings that fly a pennant, the topmost opaque pixel of the day
painting (a spire's tip), written to layout.json roofPoints as `<building>_<stage>`.

    U="uv run --no-project --with numpy --with pillow --with scipy python -I"
    $U props62.py paint <c>     # one call, ledger.jsonl here
    $U props62.py cut <c>       # the three sprites, nights, art.json, provenance
    $U props62.py roofs         # layout.json roofPoints
"""
import json, pathlib, sys, time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-62"
ACC = ROOT / "assets/images/village/iso/accessoires"
BLD = ROOT / "content/village/buildings"
SESSION, CAP = "g8l-62", 4.0
LEDGER = HERE / "ledger.jsonl"
SIZE = "1536x1024"
NAMES = ("etendard_1", "fanion_or_1", "etendard_or_1")
# the sheet's thirds, left to right, and each sprite's height on the 220 px canvas (its foot at 212)
FIT = {"etendard_1": 206, "fanion_or_1": 125, "etendard_or_1": 206}
STAGES = ("rough", "solid", "grand", "legendary", "mythic")
# the tallest roofs of the town at 12 (the pennant flies on whatever stage the hero's rank draws)
ROOFS = ("wizard_tower", "observatory", "heroes_hall", "watchtower", "champion_arena", "castle_wall")

PROMPT = (
    "The whole background is one flat, solid, pure magenta (#FF00FF) from edge to edge: no black, no glow, no halo, no "
    "vignette, no gradient. Three separate small props for an isometric medieval village, side by side on a flat pure magenta background "
    "(#FF00FF), each one alone in its own third of the picture, upright, seen from slightly above like the lantern of "
    "image 2, painted in the same hand-painted gouache style as images 2 and 3 (a Franco-Belgian comic background), "
    "soft light from the upper left, a thin dark outline, muted dark-fantasy palette, nothing touching the edges. "
    "Left: a tall village banner: a dark weathered wooden pole with an iron spike on top and a short crossbar, a long "
    "vertical cloth banner hanging from the crossbar, deep madder red with an ochre border, a simple pale grey wolf head "
    "in the middle, a forked bottom edge, the cloth gently rippling. "
    "Middle: a small gilded pennant for the top of a roof: a thin gilt iron rod with a round gold ball on top, a long "
    "narrow swallow-tailed pennant of old gold cloth with one dark red stripe, flying to the right in the wind. "
    "Right: a tall ceremonial standard: a dark wooden pole with a gilded spearhead and a gilded crossbar, a long "
    "vertical banner of old gold cloth with a deep red wolf head and a red border, a forked bottom edge, gently rippling. "
    "Gold is a worn, warm ochre gold, never bright yellow, never shiny. No ground, no shadow, no base, no text, no "
    "other object, nothing but the magenta background around the three props.")


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def oai():
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    return O


def on_magenta(src, out, crop=None):
    i = Image.open(src).convert("RGBA")
    if crop:
        i = i.crop(crop)
    bg = Image.new("RGBA", i.size, (255, 0, 255, 255))
    bg.alpha_composite(i)
    bg.convert("RGB").save(out)


def paint(c):
    out = WORK / f"props_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.3 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    on_magenta(ACC / "lanterne_2.webp", WORK / "ref_lantern.png")
    on_magenta(BLD / "campfire/mythic.jour.webp", WORK / "ref_campfire.png", (150, 300, 750, 1000))
    t = time.time()
    oai().call(out, PROMPT, [WORK / "ref_lantern.png", WORK / "ref_campfire.png"], SIZE, "high", "low")
    print(json.dumps({"c": c, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def key(rgb):
    """The model painted the props on black with a soft glow round them (twice, whatever the prompt asked): the props
    are what is bright or textured, holes filled, plus their dark outline (2 px)."""
    lum = rgb @ [0.299, 0.587, 0.114]
    mean = nd.uniform_filter(lum, 5)
    sd = np.sqrt(np.clip(nd.uniform_filter(lum**2, 5) - mean**2, 0, None))
    core = (lum > 100) | ((sd > 14) & (lum > 30))
    m = nd.binary_opening(nd.binary_fill_holes(nd.binary_closing(core, iterations=4)), iterations=2)
    # the glow the closing caught (between the pennant's tails): smooth, dim and away from any painted pixel
    m &= ~((sd < 7) & (lum < 125) & (lum > 12) & ~nd.binary_dilation(core, iterations=3)
           & (rgb[..., 0] - rgb[..., 1] < 50))  # red cloth is smooth and dim too
    m = nd.binary_opening(m, iterations=1)
    m = nd.binary_dilation(m, iterations=1)
    y = lum[..., None]
    calm = y + (rgb - y) * 0.85  # a little quieter than the sheet: the village's muted palette
    return np.clip(calm, 0, 255), m.astype(float)


def cut(c):
    sheet = np.asarray(Image.open(WORK / f"props_c{c}.png").convert("RGB"), float)
    rgb, a = key(sheet)
    lab, n = nd.label(a > 0.5)
    sizes = nd.sum(np.ones_like(a), lab, range(1, n + 1))
    W = sheet.shape[1]
    sys.path.insert(0, str(ROOT / "scripts/iso"))
    from famille_jour import nuit
    art = json.loads((ROOT / "content/village/map/art.json").read_text())
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    for k, name in enumerate(NAMES):
        third = np.zeros_like(a, bool)
        third[:, k * W // 3 : (k + 1) * W // 3] = True
        keep = [i + 1 for i in range(n) if sizes[i] > 400 and (third & (lab == i + 1)).sum() > 0.5 * sizes[i]]
        m = np.isin(lab, keep)
        m = nd.binary_dilation(m, iterations=2)
        ys, xs = np.nonzero(m)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        al = (a * m)[y0:y1, x0:x1]
        al = nd.gaussian_filter(al, 0.6) * (al > 0.02)
        piece = np.dstack([rgb[y0:y1, x0:x1], al * 255]).astype(np.uint8)
        im = Image.fromarray(piece, "RGBA")
        h = FIT[name]
        w = round(im.width * h / im.height)
        if w > 230:
            w, h = 230, round(im.height * 230 / im.width)
        im = im.resize((w, h), Image.LANCZOS)
        canvas = Image.new("RGBA", (240, 220), (0, 0, 0, 0))
        # the pole's foot (the lowest opaque column's centre) stands on the canvas foot (120, 212)
        aa = np.asarray(im.getchannel("A")) > 128
        rows = np.nonzero(aa.any(1))[0]
        foot_x = int(np.median(np.nonzero(aa[rows[-1] - 3 : rows[-1] + 1].any(0))[0]))
        ox, oy = 120 - foot_x, 212 - h
        ox = min(max(ox, 0), 240 - w)
        canvas.alpha_composite(im, (ox, oy))
        day = ACC / f"{name}.webp"
        canvas.save(day, "WEBP", quality=92, method=6, exact=True)
        nuit(canvas, None).save(ACC / f"{name}.nuit.webp", "WEBP", quality=92, method=6, exact=True)
        art["decor"][name] = {"day": f"assets/images/village/iso/accessoires/{name}.webp",
                              "night": f"assets/images/village/iso/accessoires/{name}.nuit.webp", "production": True}
        base = {"provider": "OpenAI Images API", "model": "gpt-image-2.6-sunburst",
                "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0"}
        prov[f"assets/images/village/iso/accessoires/{name}.webp"] = {
            **base, "derived_from": f"~/.cache/bati-art-loop/iso/g8l-62/props_c{c}.png",
            "how": ("G8L-62 (docs/architecture/engine/g8-look/tracks/g8l-62/props62.py): one of three props painted on "
                    f"one OpenAI gpt-image-2.6-sunburst sheet (candidate {c}, prompt there, the shipped lantern and the "
                    "campfire mythic as style references), keyed off the dark ground it was painted on, laid on the 240 x 220 decor canvas, "
                    "WebP q92")}
        prov[f"assets/images/village/iso/accessoires/{name}.nuit.webp"] = {
            **base, "derived_from": f"assets/images/village/iso/accessoires/{name}.webp",
            "how": "the night: the day file graded by scripts/iso/famille_jour.py nuit (no light kept), no model call"}
        print("cut", name, (w, h), "at", (ox, oy))
    art["decor"] = dict(sorted(art["decor"].items()))
    (ROOT / "content/village/map/art.json").write_text(json.dumps(art, indent=2, ensure_ascii=False) + "\n")
    prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


def roofs():
    """Rewrites only the roofPoints block of layout.json, in its own one-line-per-point layout."""
    import re
    lp = ROOT / "content/village/map/layout.json"
    text = lp.read_text()
    pts = json.loads(text)["roofPoints"]
    for b in ROOFS:
        for s in STAGES:
            f = BLD / b / f"{s}.jour.webp"
            if not f.exists():
                continue
            al = np.asarray(Image.open(f).getchannel("A")) > 200
            al = nd.binary_opening(al, iterations=2)  # a stray hair or spark is not a roof
            rows = np.nonzero(al.sum(1) >= 3)[0]
            y = int(rows[0])
            xs = np.nonzero(al[y : y + 6].any(0))[0]
            pts[f"{b}_{s}"] = [int(np.median(xs)), y + 6]
            print(b, s, pts[f"{b}_{s}"])
    body = ",\n".join(f'    "{k}": [{v[0]}, {v[1]}]' for k, v in sorted(pts.items()))
    text, n = re.subn(r'"roofPoints": \{[^}]*\}', '"roofPoints": {\n' + body + "\n  }", text)
    assert n == 1
    lp.write_text(text)


if __name__ == "__main__":
    a = sys.argv[1:]
    {"paint": lambda: paint(int(a[1])), "cut": lambda: cut(int(a[1])), "roofs": roofs}[a[0]]()
