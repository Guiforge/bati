"""G8L-75: the keep as a ladder of five (7, 9, 10, 11, 12) and the monument's three stages in the village's own hand.
OpenAI gpt-image-2.6-sunburst (oai.py, this task's ledger), each building's stages on one sheet so one call paints one hand.

    python3 -I keep75.py guide              # blockout of the five keep stages (image 1) and the hand reference (image 2)
    python3 -I keep75.py paint keep <c>     # one call: the five keep stages
    python3 -I keep75.py paint mon <c>      # one call: the three monument stages, same design, the village's hand
    python3 -I keep75.py paint2 keep|mon <from> <c>  # second pass: <from>'s cut stages as image 1, colour muted
    python3 -I keep75.py cut keep|mon <c>   # keyed; keep: base centred on the footprint (keep68), monument: yard on the shipped yard (mon65)
    python3 -I keep75.py sheet              # candidates beside what ships, for the eye
    python3 -I keep75.py apply keep|mon <c> # day written, night from the hand points (points75.json / hand.json), masks, provenance

The keep's canvas is G8L-68's (576 x 1024, anchor 288,905), its crown scale 1.24 -> 1.34 (5.97 px a dp). Its tops are bound by the
fountain, which stands right behind it on screen: probe.ts maps the fountain into this canvas (`zone`); free above the
tower's axis up to y ~110, beside it to y ~190. Blockout heights at 1.34 (painted box, forecourt
included): 7 ~66 dp, 9 ~105 dp, 10 ~124 dp, 11 ~134 dp, 12 ~158 dp.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402


def _load(name, rel):
    spec = importlib.util.spec_from_file_location(name, HERE.parent / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


k68 = _load("keep68", "g8l-68/keep68.py")
k68.oai = oai  # its paint is unused; never write g8l-68's ledger
m65 = _load("mon65", "g8l-65/mon65.py")
m65.oai = oai
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-75"
k68.WORK = m65.WORK = WORK
mon = m65.mon
D = k68.D
DM = mon.D
W, H = k68.W, k68.H
STAGES = ["keep_base", "keep_roofed", "keep_full", "keep_hoard", "keep"]  # 7, 9, 10, 11, 12
MSTAGES = m65.STAGES
ORIG = WORK / "orig"
STONE, DARK, WOOD, SLATE, GOLD, RED, FIRE, LIT = k68.STONE, k68.DARK, k68.WOOD, k68.SLATE, k68.GOLD, k68.RED, k68.FIRE, k68.LIT
cyl, flag, windows = k68._cyl, k68._flag, k68._windows


def _cone(d, cx, base, top, rx, col):
    d.polygon([(cx - rx, base), (cx, top), (cx + rx, base)], fill=col)


def _crenels(d, top, rx, cx=288, n=7):
    for i in range(n):
        x = cx - rx + 8 + i * (2 * rx - 16) / (n - 1)
        d.rectangle((x - 9, top - 22, x + 9, top), fill=STONE)


def _stage(k: int) -> Image.Image:
    im = Image.new("RGB", (W, H), k68.MAGENTA)
    d = ImageDraw.Draw(im)
    k68._paving(d)
    if k == 0:  # 7: a low rough stone drum, flat timber platform with a plank parapet on top, no roof
        cyl(d, 640, 118, STONE)
        cyl(d, 600, 126, WOOD, cy=640)
        for x in range(170, 410, 26):
            d.rectangle((x, 575, x + 10, 615), fill=(96, 66, 42))
        d.rectangle((220, 730, 250, 800), fill=(60, 40, 30))
    elif k == 1:  # 9: taller stone drum, a plain slate cone, a door, two slits
        cyl(d, 470, 108, STONE)
        _cone(d, 288, 470, 300, 126, SLATE)
        windows(d, [288], [620], lit=False)
        d.rectangle((262, 760, 314, 860), fill=(60, 40, 30))
    elif k == 2:  # 10: the full keep, broad, a corbelled crenellated crown, a slate cone, lit windows, two banners
        cyl(d, 400, 124, STONE)
        cyl(d, 350, 136, DARK, cy=400)
        _crenels(d, 350, 136)
        _cone(d, 288, 340, 185, 112, SLATE)
        windows(d, [250, 326], [500, 640])
        for x in (196, 380):
            d.rectangle((x - 16, 440, x + 16, 580), fill=RED)
        d.rectangle((262, 770, 314, 870), fill=(60, 40, 30))
    elif k == 3:  # 11: taller, a timber hoarding round the top under the cone, a slim side turret on the right
        cyl(d, 360, 124, STONE)
        cyl(d, 300, 138, WOOD, cy=360)
        _cone(d, 288, 300, 125, 116, SLATE)
        cyl(d, 330, 36, STONE, cx=430, cy=640)
        _cone(d, 430, 330, 230, 44, SLATE)
        windows(d, [250, 326], [440, 580, 720])
        for x in (196, 380):
            d.rectangle((x - 16, 420, x + 16, 570), fill=RED)
        d.rectangle((262, 770, 314, 870), fill=(60, 40, 30))
    else:  # 12: crowned: gilded cone and a thin gilded spire, gilded crown, right turret with the great plain standard, left beacon
        cyl(d, 340, 126, STONE)
        cyl(d, 290, 140, DARK, cy=340)
        _crenels(d, 290, 140)
        _cone(d, 288, 280, 110, 118, GOLD)
        d.line((288, 110, 288, 14), fill=GOLD, width=6)
        d.ellipse((280, 8, 296, 24), fill=GOLD)
        cyl(d, 330, 38, STONE, cx=440, cy=650)
        _cone(d, 440, 330, 250, 46, GOLD)
        d.line((470, 340, 470, 274), fill=(40, 30, 20), width=5)
        d.polygon([(470, 280), (560, 290), (544, 330), (560, 372), (470, 366)], fill=RED)
        cyl(d, 360, 30, STONE, cx=146, cy=600)
        d.ellipse((126, 318, 166, 352), fill=FIRE)
        windows(d, [250, 326], [420, 560, 700])
        for x in (196, 380):
            d.rectangle((x - 16, 400, x + 16, 560), fill=RED)
        d.rectangle((262, 770, 314, 870), fill=(60, 40, 30))
    return im


def _ref() -> None:
    """The hand: the gatehouse (castle_wall mythic), the forge and a rampart corner, cropped to alpha, on magenta."""
    paths = ["castle_wall/mythic.jour.webp", "forge/mythic.jour.webp"]
    ims = [Image.open(ROOT / "content/village/buildings" / p).convert("RGBA") for p in paths]
    ims = [im.crop(im.getchannel("A").getbbox()) for im in ims]
    hh = 900
    ims = [im.resize((round(im.width * hh / im.height), hh), Image.LANCZOS) for im in ims]
    o = Image.new("RGBA", (sum(i.width for i in ims) + 40 * (len(ims) + 1), hh + 80), (255, 0, 255, 255))
    x = 40
    for im in ims:
        o.alpha_composite(im, (x, 40))
        x += im.width + 40
    o.convert("RGB").save(WORK / "ref_hand.png")


def guide() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    ORIG.mkdir(exist_ok=True)
    for f in list(D.glob("*.webp")) + list(DM.glob("*.webp")):
        if not (ORIG / f.name).exists():
            Image.open(f).save(ORIG / f.name, lossless=True)
    sheet = Image.new("RGB", (W * 5, H), k68.MAGENTA)
    for k in range(5):
        sheet.paste(_stage(k), (k * W, 0))
    sheet.save(WORK / "in_keep.png")
    msheet = Image.new("RGBA", (W * 3, H), (255, 0, 255, 255))
    for k, s in enumerate(MSTAGES):
        msheet.alpha_composite(Image.open(ORIG / f"{s}.jour.webp").convert("RGBA"), (k * W, 0))
    msheet.convert("RGB").save(WORK / "in_mon.png")
    _ref()


TAIL = ("No animal, no emblem, no crest, no heraldry, no device, no pattern on any cloth or shield anywhere. No text, no "
        "letters, no people. The background stays one flat untextured pure magenta (#FF00FF) everywhere, no halo, no "
        "shadow on the magenta.")

HAND = (
    "Image 2 shows two buildings of the same village (a gatehouse and a forge): that is the hand to match EXACTLY, "
    "as if the same artist painted it on the same day: drawn dark ink contour lines of varying weight, heavier on the "
    "outer silhouette and under overhangs, thin and broken on stone joints; visible brush strokes and grain; worn, "
    "uneven dressed stone of irregular blocks with chipped edges, moss in the joints, rain stains, grime at the foot; "
    "warm ochre light on the left faces, cool grey shade on the right. The SAME MUTED, EARTHY, LOW-SATURATION palette "
    "as image 2: stone a warm grey, wood a dull brown, slate a dark blue-grey; any red is a dull, dusty brick crimson "
    "like image 2's, never a bright pure red; any gold is a worn old brass and ochre gilding with dark ink and brown "
    "shading in it, never shiny yellow, never metallic glare. Never smooth, never airbrushed, never plastic, never a "
    "3D render: a hand-painted inked illustration, dark fantasy. ")

KEEP = (
    "Image 1 is a rough grey blockout of the five stages of the KEEP, the master tower of an isometric dark-fantasy "
    "village game, each alone on flat magenta, left to right: level 7, 9, 10, 11, 12. Each stage is the reward for a "
    "whole level of training and must be a FINISHED building, never a building site: no scaffold, no crane, no "
    "ladder, no tools, no loose blocks. Keep each stage's base on the same ground spot as in image 1, the same camera, "
    "angle and scale, and EXACTLY image 1's heights and widths: never taller, never wider, nothing above image 1's top "
    "point of each stage. Every stage stands on a small square forecourt of worn flagstones. Each stage must be "
    "clearly better than the one before it at a glance, by its SILHOUETTE. "
    "Level 7: a low, rough, thick round stone tower base, unfinished-looking but solid, rough fieldstone, flat top "
    "with a timber platform and a plank parapet of rough posts around it, no roof, a plain plank door: a town that "
    "starts to fortify. "
    "Level 9: a taller round stone tower with a plain dark SLATE cone roof, a heavy iron-bound door, two arrow slits. "
    "Level 10: the FULL KEEP: a broad, massive round tower of dressed stone, a corbelled crenellated crown jutting out "
    "round its top, a slate cone behind the crenels, two storeys of small windows glowing warm, two plain dull "
    "crimson banners hung on its wall, an iron-bound door. "
    "Level 11: the keep taller, a covered timber war gallery (hoarding) on beams round its top under the slate cone, "
    "and a slim round side turret on its right with its own small slate cone, three storeys of warm windows, the two "
    "plain banners. "
    "Level 12: the keep crowned, the proudest: the crenellated crown trimmed in old gold, its cone covered in worn "
    "gilded tiles, a thin gilded spire with a small orb on the very top, the right turret's cone gilded and from it a "
    "tall pole flying ONE GREAT PLAIN STANDARD to the right, a long swallow-tailed dull crimson cloth with a thin gold "
    "border and nothing on it, a small left turret carrying a beacon fire in an iron cresset, three storeys of warm "
    "windows, the two banners. ")

MON = (
    "Image 1 shows the three stages of a statue monument of the same village, each alone on flat magenta: left level "
    "10 (a plinth with a planted sword, shield and helm), middle level 11 (the statue under a veil), right level 12 "
    "(the bronze hero unveiled). Keep EVERYTHING of image 1's design exactly where it is: the same yard, steps, plinth, "
    "braziers and flames, banner poles, the same statue, pose, face and size, the same positions and outlines on the "
    "canvas. Only the painting changes, into image 2's hand. The middle stage's veil: a heavy, matte, dull dusty "
    "crimson wool cloth (the colour of old brick, darker in its folds), with deep painted folds outlined in ink, "
    "brush texture, worn, tied with dull old-gold ropes, never shiny, never smooth, never plastic, never satin. The "
    "right stage's bronze: dark weathered bronze with verdigris, its gilding worn old brass, not shiny gold. The "
    "four banners become PLAIN dull crimson cloth with a thin old-gold border, nothing painted on the field, no "
    "flower, no device; keep their shapes and poles. The fallen cloth at 12 the same dull crimson as the veil. ")

PROMPTS = {"keep": KEEP + HAND + TAIL, "mon": MON + HAND + TAIL}
SIZES = {"keep": f"{W * 5}x{H}", "mon": f"{W * 3}x{H}"}


MUTE = (
    "Image 1 is already this village's building, painted: keep EVERYTHING of it exactly where it is, the same "
    "silhouettes, outlines, heights, widths, positions, windows, cloth, fires and forecourts. Only the colour is "
    "brought down to image 2's: it is MORE SATURATED than its neighbours and looks glued on. ")
GILT = (
    "All gold becomes tarnished old brass: a dark brownish ochre with olive-brown shadows and only a few small dull "
    "highlights, as muted as image 2's wood, NEVER bright yellow, never lemon, never shiny. Every crimson cloth "
    "becomes the dusty dark brick red of old wool, greyed, darker in its folds. ")
STANDARD = (
    "On the rightmost stage the plain standard on the right turret's pole becomes a GREAT long plain swallow-tailed "
    "cloth, twice as long as now, hanging and waving DOWNWARD along the right of the turret, never higher than now and "
    "never past the right edge of its stage. ")
HALF = (
    "Measure it: every red here (the veil, the four banners, the fallen cloth, the ribbons, the flowers) must come out "
    "at about HALF the saturation it has in image 1: a greyed, brownish, dried-blood red close to image 2's brick and "
    "rust tones, its lights a dusty rose-brown, its folds near brown-black. The sword's gold, the ropes and tassels, "
    "the laurels and the trims a dark tarnished brass at half their brightness. The bronze statue a dark grey-green "
    "bronze. The stone the warm grey of image 2. Keep the ink and the brushwork. ")
PROMPTS2 = {"keep": MUTE + GILT + STANDARD + HAND + TAIL, "mon": MUTE + GILT + HAND + TAIL,
            "mon_half": MUTE + HALF + HAND + TAIL}


def paint2(what: str, c_from: int, c: int, complexity: str = "medium") -> None:
    """Second pass: candidate `c_from`'s cut stages on magenta as image 1, colour brought to the neighbours'."""
    guide()
    names, n = (STAGES, 5) if what == "keep" else (MSTAGES, 3)
    pre = "keep" if what == "keep" else "monument"
    sheet = Image.new("RGBA", (W * n, H), (255, 0, 255, 255))
    for k, s in enumerate(names):
        sheet.alpha_composite(Image.open(WORK / f"{pre}_c{c_from}_{s}.webp").convert("RGBA"), (k * W, 0))
    sheet.convert("RGB").save(WORK / f"in2_{what}_c{c_from}.png")
    key = "mon_half" if what == "mon" and c >= 2 else what  # c2+: the measured half-saturation ask
    res = oai.call(WORK / f"{what}_c{c}.png", PROMPTS2[key], [WORK / f"in2_{what}_c{c_from}.png", WORK / "ref_hand.png"],
                   SIZES[what], "high", complexity)
    print(json.dumps(res)[:300])


def paint(what: str, c: int, complexity: str = "medium") -> None:
    guide()
    res = oai.call(WORK / f"{what}_c{c}.png", PROMPTS[what], [WORK / f"in_{what}.png", WORK / "ref_hand.png"],
                   SIZES[what], "high", complexity)
    print(json.dumps(res)[:300])


def cut(what: str, c: int) -> None:
    if what == "keep":
        k68.STAGES = STAGES
        src = Image.open(WORK / f"keep_c{c}.png")
        # keep68.cut reads W*3; lay the five-stage sheet through it one stage at a time
        log = {}
        for k, s in enumerate(STAGES):
            part = src.resize((W * 5, H), Image.LANCZOS).crop((k * W, 0, (k + 1) * W, H))
            tmp = Image.new(part.mode, (W * 3, H), (255, 0, 255) if part.mode == "RGB" else (255, 0, 255, 0))
            tmp.paste(part, (0, 0))
            tmp.save(WORK / f"keep_c{c}{s}.png")
            k68.STAGES = [s]
            import io, contextlib
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                k68.cut(f"{c}{s}")
            log.update(json.loads(buf.getvalue()))
            (WORK / f"keep_c{c}{s}_{s}.webp").rename(WORK / f"keep_c{c}_{s}.webp")
        print(json.dumps(log))
    else:
        from PIL import ImageChops, ImageFilter
        heart = k68.heart
        src = Image.open(WORK / f"mon_c{c}.png").resize((W * 3, H), Image.LANCZOS)
        solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
        (ox, oy) = mon.yard_centre(solid(Image.open(ORIG / "monument.jour.webp")))
        log = {}
        for k, s in enumerate(MSTAGES):
            part = src.crop((k * W, 0, (k + 1) * W, H))
            # on transparency (its glow is colour under alpha 0) its alpha is used, else the magenta key (keep68.cut)
            if part.mode == "RGBA" and part.getchannel("A").getextrema()[0] == 0:
                part.putalpha(part.getchannel("A").point(lambda v: 0 if v < 24 else min(255, round(v * 255 / 250))))
                canvas = heart.specks(part)
            else:
                canvas = heart.specks(heart.keyed(part))
            # every stage registers on the shipped unveiled stage's yard, as mon65.cut
            nx, ny = mon.yard_centre(solid(canvas))
            dx, dy = round(ox - nx), round(oy - ny)
            canvas = ImageChops.offset(canvas, dx, dy)
            a = canvas.getchannel("A")
            edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                       ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
            canvas = heart.holes(heart.defringe(Image.composite(heart.P.despill(canvas.copy()), canvas, edge)))
            canvas.save(WORK / f"monument_c{c}_{s}.webp", "WEBP", quality=92, method=6)
            log[s] = {"shift": [dx, dy], "bbox": solid(canvas).getbbox(),
                      "ship_bbox": solid(Image.open(ORIG / f"{s}.jour.webp")).getbbox()}
        print(json.dumps(log))


def sheet() -> None:
    """Rows: shipped keep stages (ORIG, 10 11 12 under 10 11 12), each keep candidate; then monument rows."""
    rows = []
    old = {s: ORIG / f"{s}.jour.webp" for s in ("keep_hoard", "keep_tower", "keep")}
    rows.append([None, None, Image.open(old["keep_hoard"]), Image.open(old["keep_tower"]), Image.open(old["keep"])])
    for c in range(4):
        if (WORK / f"keep_c{c}_keep.webp").exists():
            rows.append([Image.open(WORK / f"keep_c{c}_{s}.webp") for s in STAGES])
    rows.append([Image.open(ORIG / f"{s}.jour.webp") for s in MSTAGES] + [None, None])
    for c in range(4):
        if (WORK / f"monument_c{c}_monument.webp").exists():
            rows.append([Image.open(WORK / f"monument_c{c}_{s}.webp") for s in MSTAGES] + [None, None])
    o = Image.new("RGBA", (W * 5, H * len(rows)), (70, 74, 70, 255))
    for j, row in enumerate(rows):
        for k, im in enumerate(row):
            if im is not None:
                o.alpha_composite(im.convert("RGBA"), (k * W, j * H))
    o = o.resize((o.width // 2, o.height // 2), Image.LANCZOS)
    o.convert("RGB").save(WORK / "sheet.jpg", quality=86)


PROV_LICENCE = "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0"


def apply(what: str, c: int) -> None:
    from integrate import ecrire_json, masque  # keep68's sys.path
    pts = json.loads((HERE / "points75.json").read_text())
    if what == "keep":
        prov = {}
        m = {"canvas": [W, H], "contact": [[0, 0], [1, 0], [1, 1], [0, 1]], "masks": {}, "points": {}}
        for f in D.glob("*.webp"):
            f.unlink()
        for s in STAGES:
            d = D / f"{s}.jour.webp"
            Image.open(WORK / f"keep_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
            day = Image.open(d).convert("RGBA")
            src = [(*v, 0.6 if "lit" in n else 1.2) for n, v in pts["keep"].items() if n.endswith("_" + s)]
            k68.night(day, src).save(D / f"{s}.nuit.webp", "WEBP", quality=90, method=6)
            assert Image.open(D / f"{s}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
            k = f"content/village/buildings/keep/{s}"
            prov[f"{k}.jour.webp"] = {
                "derived_from": (f"~/.cache/bati-art-loop/iso/g8l-75/keep_c{c}.png (image 1: keep75.py's blockout of "
                                 "the five stages on magenta, image 2: castle_wall and forge mythic day side by side)"),
                "how": ("G8L-75: the keep's five stages (7 a stone base under a timber platform, 9 a slate-roofed "
                        "tower, 10 the full keep, 11 taller with a hoarding and a turret, 12 gilded with a plain "
                        "standard and a beacon) in the village's hand and palette (docs/architecture/engine/g8-look/"
                        "tracks/g8l-75/keep75.py, PROMPTS['keep']), keyed, base centred on the footprint, WebP q90."),
                "licence": PROV_LICENCE, "model": f"{oai.MODEL} (OpenAI Images API)"}
            prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": (
                "G8L-75: its night from the new day (g8l-68/keep68.py night): relight's rallumer, then warm light from "
                "each lit window and fire hand point (g8l-75/points75.json); alpha identical.")}
            m["masks"][s] = masque(day.getchannel("A"))
        m["top"] = min(Image.open(D / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                       for s in STAGES)
        ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
        ecrire_json(D / "masks.json", dict(sorted(m.items())))
        ecrire_json(D / "hand.json", {"offsets": {}, "points": dict(sorted(pts["keep"].items()))})
    else:
        hand = json.loads((DM / "hand.json").read_text())
        hand["points"].update(pts.get("mon", {}))
        ecrire_json(DM / "hand.json", hand)
        old = json.loads((DM / "provenance.json").read_text())
        m65.apply(c)  # writes day, night (mon.night from hand.json), masks
        prov = json.loads((DM / "provenance.json").read_text())
        for s in MSTAGES:
            k = f"content/village/buildings/monument/{s}"
            prov[f"{k}.jour.webp"] = {
                **old[f"{k}.jour.webp"],
                "derived_from": (f"~/.cache/bati-art-loop/iso/g8l-75/mon_c{c}.png (image 1: mon_c0's three cut stages, itself from G8L-65's, on "
                                 "magenta, image 2: castle_wall and forge mythic day side by side)"),
                "how": ("G8L-75: G8L-65's monument repainted in the village's hand and palette (inked folds, a matte "
                        "dull crimson veil, worn brass gilding), same design, its banners plain crimson with a gold "
                        "border (docs/architecture/engine/g8-look/tracks/g8l-75/keep75.py, PROMPTS['mon']), keyed, "
                        "registered on the unveiled stage's yard, WebP q90.")}
            prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": (
                "G8L-75: its night from the new day (G8L-59's mon.py night): relight's rallumer, then warm light from "
                "each brazier hand point; alpha identical.")}
        ecrire_json(DM / "provenance.json", dict(sorted(prov.items())))


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"guide": guide, "sheet": sheet,
     "paint": lambda: paint(rest[0], int(rest[1]), *rest[2:]),
     "paint2": lambda: paint2(rest[0], int(rest[1]), int(rest[2]), *rest[3:]),
     "cut": lambda: cut(rest[0], int(rest[1])),
     "apply": lambda: apply(rest[0], int(rest[1]))}[cmd]()
