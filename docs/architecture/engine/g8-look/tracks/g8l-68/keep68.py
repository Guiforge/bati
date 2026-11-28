"""G8L-68: the keep, the town's master tower, a rankless building like the monument (crowns at 10, 11, 12, no rank),
painted by OpenAI gpt-image-2.6-sunburst, the three stages on one sheet, two candidates (c0 a round keep, c1 a square
keep with corner turrets).

    python3 -I keep68.py guide <c>               # the blockout sheet (image 1) and the hand reference (image 2)
    python3 -I keep68.py paint <c> [complexity]  # one call
    python3 -I keep68.py cut <c>                 # keyed, each stage's base centred on the footprint's centre
    python3 -I keep68.py apply <c>               # day written, night lit from its window and fire hand points, masks,
                                                 # provenance (hand points from points68.json, read by eye)

Each stage on a 576 x 1024 canvas at the monument's scale when painted (1.9563); shipped at 1.24 (6.45 px a dp), the size at which it hides at most about 3 % of any trophy; the 1 x 1 footprint's front corner
at ANCHOR. Heights asked: 10 about 120 dp, 11 about 175 dp, 12 about 215 dp, painted box base included.
"""
import importlib.util, json, math, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "bld")]
import oai  # noqa: E402

sys.path.insert(1, str(HERE.parent / "g8l-59"))
_spec = importlib.util.spec_from_file_location("mon59", HERE.parent / "g8l-59" / "mon.py")
mon = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mon)
heart = mon.heart

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-68"
D = ROOT / "content/village/buildings/keep"
STAGES = ["keep_hoard", "keep_tower", "keep"]
W, H = 576, 1024
ANCHOR = (288, 905)
CENTRE = (288, 856)  # the footprint's centre: half a cell (98 px) above the front corner
MAGENTA = (255, 0, 255)
STONE, DARK, WOOD, SLATE, GOLD, RED, FIRE, LIT = (
    (150, 146, 138), (90, 88, 84), (122, 84, 52), (72, 78, 92), (214, 172, 64), (168, 32, 30), (250, 150, 40),
    (250, 200, 90))


def _cyl(d: ImageDraw.ImageDraw, top: int, rx: int, col, cx: int = 288, cy: int = CENTRE[1]) -> None:
    ry = rx // 2
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=DARK)
    d.rectangle((cx - rx, top, cx + rx, cy), fill=col)
    d.rectangle((cx, top, cx + rx, cy), fill=tuple(int(v * 0.78) for v in col))
    d.ellipse((cx - rx, top - ry, cx + rx, top + ry), fill=tuple(min(255, int(v * 1.1)) for v in col))


def _box(d: ImageDraw.ImageDraw, top: int, half: int, col, cx: int = 288, cy: int = CENTRE[1]) -> None:
    """A square tower on the iso diamond of half width `half` px, walls up to `top` at the back corner."""
    h = cy - top
    l, r, f, b = (cx - half, cy), (cx + half, cy), (cx, cy + half // 2), (cx, cy - half // 2)
    d.polygon([l, f, (f[0], f[1] - h), (l[0], l[1] - h)], fill=col)
    d.polygon([f, r, (r[0], r[1] - h), (f[0], f[1] - h)], fill=tuple(int(v * 0.78) for v in col))
    d.polygon([(p[0], p[1] - h) for p in (l, f, r, b)], fill=tuple(min(255, int(v * 1.1)) for v in col))


def _flag(d, x, y0, y1, w, h, col=RED):
    d.line((x, y0, x, y1), fill=(40, 30, 20), width=5)
    d.polygon([(x, y1), (x + w, y1 + h // 3), (x + w - 10, y1 + h // 2), (x + w, y1 + h), (x, y1 + h)], fill=col)


def _windows(d, xs, ys, lit=True):
    for x in xs:
        for y in ys:
            d.rectangle((x - 7, y - 16, x + 7, y + 16), fill=LIT if lit else (30, 26, 24))


def _paving(d):
    cx, cy = CENTRE
    d.polygon([(cx - 150, cy), (cx, cy + 75), (cx + 150, cy), (cx, cy - 75)], fill=(176, 170, 158))


def _round(k: int) -> Image.Image:
    im = Image.new("RGB", (W, H), MAGENTA)
    d = ImageDraw.Draw(im)
    _paving(d)
    if k == 0:  # 10: a stout stone base, a timber hoarding on its top, one banner
        _cyl(d, 600, 112, STONE)
        _cyl(d, 520, 130, WOOD, cy=600)
        d.polygon([(158, 520), (288, 430), (418, 520)], fill=(100, 70, 50))
        _windows(d, [250, 330], [700], lit=False)
        _flag(d, 300, 470, 380, 90, 70)
    elif k == 1:  # 11: the full keep, dressed stone, machicolations, slate cone, lit windows, banners
        _cyl(d, 330, 112, STONE)
        _cyl(d, 330, 124, DARK, cy=360)
        d.polygon([(158, 330), (288, 120), (418, 330)], fill=SLATE)
        _windows(d, [250, 330], [460, 600, 740])
        for x in (200, 376):
            d.rectangle((x - 18, 420, x + 18, 560), fill=RED)
    else:  # 12: crowned, gilded cone and finial, a great standard, a beacon turret, the tallest
        _cyl(d, 290, 116, STONE)
        _cyl(d, 290, 128, DARK, cy=320)
        d.polygon([(156, 290), (288, 95), (420, 290)], fill=GOLD)
        d.line((288, 95, 288, 40), fill=GOLD, width=8)
        d.ellipse((276, 28, 300, 52), fill=GOLD)
        _cyl(d, 330, 34, STONE, cx=420, cy=560)
        d.ellipse((396, 290, 444, 330), fill=FIRE)
        _flag(d, 170, 330, 40, 120, 110)
        _windows(d, [250, 330], [420, 560, 700])
        for x in (200, 376):
            d.rectangle((x - 18, 380, x + 18, 540), fill=RED)
    return im


def _turrets(d, top: int, half: int, roof, h: int = 70) -> None:
    """A round turret on the left, front and right corners of a square top at `top` (its back corner's height)."""
    for cx, cy in ((288 - half, top), (288 + half, top), (288, top + half // 2)):
        _cyl(d, cy - h, 28, STONE, cx=cx, cy=cy)
        d.polygon([(cx - 32, cy - h), (cx, cy - h - 90), (cx + 32, cy - h)], fill=roof)


def _square(k: int) -> Image.Image:
    im = Image.new("RGB", (W, H), MAGENTA)
    d = ImageDraw.Draw(im)
    _paving(d)
    if k == 0:  # 10: a stout square base under a timber hoarding, one banner
        _box(d, 600, 118, STONE)
        _box(d, 530, 132, WOOD, cy=CENTRE[1] - 256)
        d.polygon([(156, 530), (288, 450), (420, 530)], fill=(100, 70, 50))
        _flag(d, 300, 490, 400, 90, 70)
    elif k == 1:  # 11: the full keep, corner turrets, slate roofs, lit windows, banners
        _box(d, 340, 118, STONE)
        d.polygon([(190, 340), (288, 170), (386, 340)], fill=SLATE)
        _turrets(d, 340, 118, SLATE)
        _windows(d, [220, 350], [470, 610, 750])
    else:  # 12: crowned, gilded roofs, finial, standard, beacon
        _box(d, 300, 122, STONE)
        d.polygon([(186, 300), (288, 100), (390, 300)], fill=GOLD)
        d.line((288, 100, 288, 45), fill=GOLD, width=8)
        d.ellipse((276, 33, 300, 57), fill=GOLD)
        _turrets(d, 300, 122, GOLD)
        d.ellipse((392, 120, 428, 150), fill=FIRE)
        _flag(d, 160, 250, 30, 120, 100)
        _windows(d, [220, 350], [430, 570, 710])
    return im


def guide(c: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (W * 3, H), MAGENTA)
    for k in range(3):
        sheet.paste((_square if c % 2 else _round)(k), (k * W, 0))
    sheet.save(WORK / f"in_keep_c{c}.png")
    refs = [Image.open(ROOT / f"content/village/buildings/{p}.jour.webp").convert("RGBA")
            for p in ("castle_wall/mythic", "heroes_hall/mythic")]
    ref = Image.new("RGBA", (896 * 2, 1152), (255, 0, 255, 255))
    for i, r in enumerate(refs):
        ref.alpha_composite(r, (i * 896, 0))
    ref.convert("RGB").resize((1344, 864), Image.LANCZOS).save(WORK / "ref_hand.png")


SHAPE = {
    0: ("a massive ROUND keep, a great drum tower far broader than a watchtower, about one and a half times as wide as "
        "image 2's gatehouse towers"),
    1: ("a massive SQUARE keep, a great broad block of a tower far broader than a watchtower, with a small round "
        "turret on each corner of its top"),
}


def prompt(c: int) -> str:
    return (
        "Image 1 shows a rough grey blockout of the three stages of the KEEP, the master tower of an isometric "
        "dark-fantasy village game, each alone on flat magenta: left level 10, middle level 11, right level 12. "
        f"The keep is {SHAPE[c % 2]}, standing on a small square forecourt of worn dressed flagstones. It is the "
        "player's pride, earned by a whole level of training: each stage must be a FINISHED, proud building, never a "
        "building site: no scaffold, no crane, no ladder, no tools, no loose blocks. Paint all three in the hand of "
        "image 2 (this village's gatehouse and hall): hand painted and inked like a Belgian comic, thin broken "
        "dark-brown ink lines on every edge and stone course, flat painted shading, nothing vector, nothing "
        "3D-rendered, never glossy, light from the upper left, muted earthy palette, the same warm grey dressed stone "
        "with moss in the joints, the same dark slate. Left, level 10, a stout landmark: a short, thick tower of rough "
        "dressed stone, about three storeys, with a heavy timber hoarding (a covered wooden war gallery on beams) "
        "running round its top under a low shingled roof, arrow slits, a strong iron-bound door at its foot, one "
        "crimson banner with a gold device on a pole above the hoarding. Middle, level 11, the full keep, clearly "
        "TALLER than the left: tall walls of fine dressed stone, a corbelled machicolation and crenellations round "
        "its top, a steep dark SLATE roof, three storeys of windows glowing warm yellow, two long crimson banners "
        "with a gold device hung on its walls. Right, level 12, the keep crowned, the TALLEST and richest: the same "
        "keep a little taller, its roofs covered in GILDED gold tiles that shine, a gilded finial with a golden orb "
        "on the highest point, a GREAT crimson and gold standard flying from a tall pole, a small turret on the side "
        "carrying a BEACON fire burning in an iron cresset, gold trim on the machicolation, the windows glowing, "
        "the two banners. Each stage must outshine the one before it at a glance. Keep each stage where image 1 has "
        "it, its base on the same ground spot, the same camera, angle and scale, the heights of image 1: the left one "
        "low, the middle one much taller, the right one the tallest. No text, no letters, no people. The background "
        "stays one flat untextured pure magenta (#FF00FF) everywhere, no halo, no shadow on the magenta.")


def paint(c: int, complexity: str = "medium") -> None:
    guide(c)
    res = oai.call(WORK / f"keep_c{c}.png", prompt(c), [WORK / f"in_keep_c{c}.png", WORK / "ref_hand.png"],
                   f"{W * 3}x{H}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(c: int) -> None:
    src = Image.open(WORK / f"keep_c{c}.png").resize((W * 3, H), Image.LANCZOS)
    solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
    log = {}
    for k, s in enumerate(STAGES):
        part = src.crop((k * W, 0, (k + 1) * W, H))
        # the model answers on transparency (its glow is colour under alpha 0): its alpha is used, else the magenta key
        if part.mode == "RGBA" and part.getchannel("A").getextrema()[0] == 0:
            part.putalpha(part.getchannel("A").point(lambda v: 0 if v < 24 else min(255, round(v * 255 / 250))))
            canvas = heart.specks(part)
        else:
            canvas = heart.specks(heart.keyed(part))
        nx, ny = mon.yard_centre(solid(canvas))
        dx, dy = round(CENTRE[0] - nx), round(CENTRE[1] - ny)
        canvas = ImageChops.offset(canvas, dx, dy)
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = heart.holes(heart.defringe(Image.composite(heart.P.despill(canvas.copy()), canvas, edge)))
        canvas.save(WORK / f"keep_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        bb = solid(canvas).getbbox()
        log[s] = {"shift": [dx, dy], "bbox": bb, "h_dp": round((bb[3] - bb[1]) * 1.9563 / 8, 1),
                  "w_dp": round((bb[2] - bb[0]) * 1.9563 / 8, 1)}
    print(json.dumps(log))


def points(c: int, s: str) -> list[tuple[float, float, float]]:
    """(x, y, strength) of the lit windows and fires of a stage, read by eye on the cut (points68.json)."""
    pts = json.loads((HERE / "points68.json").read_text())[f"c{c}"]
    return [(*v, 0.6 if "lit" in n else 1.2) for n, v in pts.items() if n.endswith("_" + s)]


def night(day: Image.Image, src: list[tuple[float, float, float]]) -> Image.Image:
    """mon.py's night: relight's family grade, then warm light from each window and fire, small round the windows and
    wide round the fires, longer upward."""
    import relight as R
    w, h = day.size
    out = R.rallumer(day).convert("RGB")
    small = Image.new("L", (w // 4, h // 4))

    def light(x: float, y: float) -> float:
        v = 0.0
        for fx, fy, g in src:
            dx, dy = x - fx, y - fy
            r = 90 * g
            v += g * math.exp(-0.5 * ((dx / r) ** 2 + (dy / (r * (1.4 if dy < 0 else 0.8))) ** 2))
        return v

    small.putdata([min(255, round(255 * light(4 * x + 2, 4 * y + 2))) for y in range(h // 4) for x in range(w // 4)])
    f = small.resize((w, h), Image.BILINEAR)
    lit = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", (w, h), R.LUEUR))
    out = ImageChops.add(out, ImageChops.multiply(lit, Image.merge("RGB", (f, f, f)))).convert("RGBA")
    out.putalpha(day.getchannel("A"))
    return out


def apply(c: int) -> None:
    from integrate import ecrire_json, masque
    D.mkdir(parents=True, exist_ok=True)
    prov = json.loads((D / "provenance.json").read_text()) if (D / "provenance.json").exists() else {}
    m = {"canvas": [W, H], "contact": [[0, 0], [1, 0], [1, 1], [0, 1]], "masks": {}, "points": {}}
    for s in STAGES:
        d = D / f"{s}.jour.webp"
        Image.open(WORK / f"keep_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        day = Image.open(d).convert("RGBA")
        night(day, points(c, s)).save(D / f"{s}.nuit.webp", "WEBP", quality=90, method=6)
        assert Image.open(D / f"{s}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
        k = f"content/village/buildings/keep/{s}"
        prov[f"{k}.jour.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-68/keep_c{c}.png (image 1: keep68.py's blockout of the "
                            "three stages on magenta, image 2: content/village/buildings/castle_wall/mythic.jour.webp "
                            "and heroes_hall/mythic.jour.webp side by side)",
            "how": ("G8L-68: the keep's three stages (10 a stone base under a timber hoarding, 11 the full keep with a "
                    "slate roof, 12 crowned in gold with a standard and a beacon) (docs/architecture/engine/g8-look/"
                    f"tracks/g8l-68/keep68.py, prompt({c})), keyed, the base centred on the footprint, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": (
            "G8L-68: its night from the new day (keep68.py night): relight's rallumer, then warm light from each lit "
            "window and fire hand point (points68.json); alpha identical.")}
        m["masks"][s] = masque(day.getchannel("A"))
    m["top"] = min(Image.open(D / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for s in STAGES)
    hand = {"offsets": {}, "points": {}}
    for n, v in json.loads((HERE / "points68.json").read_text())[f"c{c}"].items():
        hand["points"][n] = v
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))
    ecrire_json(D / "hand.json", hand)


def sheet(c: int) -> None:
    """The cut stages side by side, day over night when applied, on a mid grey, for the eye."""
    row = [Image.open(WORK / f"keep_c{c}_{s}.webp").convert("RGBA") for s in STAGES]
    o = Image.new("RGBA", (W * 3, H), (70, 74, 70, 255))
    for k, im in enumerate(row):
        o.alpha_composite(im, (k * W, 0))
    o.convert("RGB").save(WORK / f"sheet_c{c}.jpg", quality=88)


if __name__ == "__main__":
    cmd, c, *rest = sys.argv[1:]
    {"guide": lambda: guide(int(c)), "paint": lambda: paint(int(c), *rest), "cut": lambda: cut(int(c)),
     "apply": lambda: apply(int(c)), "sheet": lambda: sheet(int(c))}[cmd]()
