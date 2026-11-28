"""G8L-85, no model call (OpenAI's account ran dry before item 4's repaints, see BOARD): what a local grade can do on
the top stages of the barn, the farm and the windmill.

- The barn's and the farm's golden weathercocks cut off (an animal on a building); the barn's vane pedestal and the
  farm's arrow vane stay. Alpha changes only inside those two boxes.
- The barn's two banners: their gold sheaf device and gold trim re-toned to the banner's own red, by luminance (plain
  cloth with its folds kept).
- The barn's gilded sheaf over the doors re-toned to dark carved oak, so it reads as the gable's timber carving and
  not as a gold sun.
- Gold everywhere else on the three paintings pulled toward aged brass: saturation and value down on gilded pixels
  (yellow hue, saturated, bright), the thatch and straw spared by a hue and saturation window. The "filter" read.

Night: relight.py from the new day (as G8L-67 built these nights). Masks rewritten for the two cut weathercocks.

    python3 -I degild85.py try     # into the work dir, plus a before/after sheet
    python3 -I degild85.py apply
"""
import colorsys, json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
B = ROOT / "content/village/buildings"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-85"
ORIG = WORK / "orig"

CUT = {"barn": (466, 466, 506, 514), "farm": (460, 540, 502, 578)}  # the weathercocks, canvas px
BANNERS = [(166, 700, 212, 815), (471, 746, 520, 863)]               # the barn's two banners
SHEAF = (246, 610, 406, 700)                                         # the barn's gilded gable sheaf
OAK = (0.62, 0.45, 0.32)                                             # carved oak: rgb per unit of luminance
# gilding: hue in [GOLD_H], saturation over GOLD_S, value over GOLD_V (0..1); straw and thatch sit lower in both
GOLD_H, GOLD_S, GOLD_V = (0.09, 0.16), 0.55, 0.62
# left as they are: the barn's hay (straw, not gilding, though as yellow) and the farm's golden cob (the farm's mark,
# the one gold accent kept)
KEEP = {"barn": [(288, 700, 402, 905), (160, 840, 360, 920)], "farm": [(495, 855, 630, 945)], "windmill": []}
PULL = {"barn": (0.55, 0.86), "farm": (0.7, 0.92), "windmill": (0.5, 0.85)}  # (saturation x, value x) at full gild


def orig(b: str, kind: str) -> Image.Image:
    f = ORIG / b / f"mythic.{kind}.webp"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        Image.open(B / b / f"mythic.{kind}.webp").save(f, lossless=True)
    return Image.open(f).convert("RGBA")


def lum(r, g, bl):
    return 0.299 * r + 0.587 * g + 0.114 * bl


def is_gold(r, g, bl) -> float:
    """0..1: how gilded a pixel reads (soft edges on the window)."""
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, bl / 255)
    if not GOLD_H[0] <= h <= GOLD_H[1]:
        return 0.0
    return max(0.0, min(1.0, (s - GOLD_S) / 0.12)) * max(0.0, min(1.0, (v - GOLD_V) / 0.1))


def degild(b: str, im: Image.Image) -> Image.Image:
    im = im.copy()
    px = im.load()
    ks, kv = PULL[b]
    for y in range(im.height):
        for x in range(im.width):
            r, g, bl, a = px[x, y]
            if not a or any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in KEEP[b]):
                continue
            t = is_gold(r, g, bl)
            if t:
                h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, bl / 255)
                s2, v2 = s * (1 - t + t * ks), v * (1 - t + t * kv)
                rr, gg, bb = colorsys.hsv_to_rgb(h * (1 - 0.25 * t), s2, v2)  # a little toward copper
                px[x, y] = (round(rr * 255), round(gg * 255), round(bb * 255), a)
    return im


def banners(im: Image.Image) -> Image.Image:
    px = im.load()
    for x0, y0, x1, y1 in BANNERS:
        reds = [px[x, y] for y in range(y0, y1) for x in range(x0, x1)
                if px[x, y][3] > 200 and px[x, y][0] > 120 and px[x, y][0] > 2 * px[x, y][1]]
        reds.sort(key=lambda p: lum(*p[:3]))
        r0, g0, b0, _ = reds[len(reds) // 2]
        l0 = lum(r0, g0, b0)
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, bl, a = px[x, y]
                h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, bl / 255)
                if a and 0.07 <= h <= 0.18 and s > 0.35 and v > 0.45:  # the gold device and trim
                    k = min(1.15, max(0.85, 1 + 0.3 * (lum(r, g, bl) / l0 - 1)))
                    px[x, y] = (min(255, round(r0 * k)), min(255, round(g0 * k)), min(255, round(b0 * k)), a)
        # the device's ink lines go too: inside the cloth (red, eroded off its edge) a median of itself
        box = (x0, y0, x1, y1)
        part = im.crop(box)
        cloth = Image.new("L", part.size, 0)
        cp, pp = cloth.load(), part.load()
        for y in range(part.height):
            for x in range(part.width):
                r, g, bl, a = pp[x, y]
                if a > 200 and r > 90 and r > 1.8 * g:
                    cp[x, y] = 255
        cloth = cloth.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(1.5))
        smooth = part.filter(ImageFilter.MedianFilter(9))
        im.paste(Image.composite(smooth, part, cloth), box[:2])
    return im


def sheaf(im: Image.Image) -> Image.Image:
    px = im.load()
    x0, y0, x1, y1 = SHEAF
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, bl, a = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, bl / 255)
            if a and 0.06 <= h <= 0.18 and s > 0.3 and v > 0.35:
                l = lum(r, g, bl) * 0.8
                px[x, y] = (round(l * OAK[0] / 0.5), round(l * OAK[1] / 0.5), round(l * OAK[2] / 0.5), a)
    return im


def cut(b: str, im: Image.Image) -> Image.Image:
    if b not in CUT:
        return im
    m = Image.new("L", im.size, 255)
    ImageDraw.Draw(m).rectangle(CUT[b], fill=0)
    a = Image.composite(im.getchannel("A"), Image.new("L", im.size, 0), m)
    im = im.copy()
    im.putalpha(a)
    return im


def new_day(b: str) -> Image.Image:
    im = orig(b, "jour")
    if b == "barn":
        im = sheaf(banners(im))
    return cut(b, degild(b, im))


def try_() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    tiles = []
    for b in PULL:
        new = new_day(b)
        new.save(WORK / f"degild_{b}.webp", "WEBP", lossless=True)
        old = orig(b, "jour")
        bb = old.getchannel("A").getbbox()
        pair = Image.new("RGB", (2 * (bb[2] - bb[0]), bb[3] - bb[1]), (90, 100, 90))
        pair.paste(old.crop(bb), (0, 0), old.crop(bb))
        pair.paste(new.crop(bb), (bb[2] - bb[0], 0), new.crop(bb))
        pair.thumbnail((1400, 700))
        tiles.append(pair)
    out = Image.new("RGB", (1400, sum(t.height for t in tiles)), (90, 100, 90))
    y = 0
    for t in tiles:
        out.paste(t, (0, y))
        y += t.height
    out.save(WORK / "degild_try.jpg", quality=88)


def apply() -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    for b in PULL:
        d0 = B / b
        orig(b, "nuit")
        d = d0 / "mythic.jour.webp"
        Image.open(WORK / f"degild_{b}.webp").save(d, "WEBP", quality=90, method=6)
        n = d0 / "mythic.nuit.webp"
        relight.ecrire(d, n, comme_avant=False)
        # the relit night only where the day changed and the day was not lit: the gold lanterns and the warm doorway
        # lose saturation by day, so relight.py would no longer see them as lit; the shipped night keeps them
        o_day, n_day = orig(b, "jour"), Image.open(d).convert("RGBA")
        diff = ImageChops.difference(o_day.convert("RGB"), n_day.convert("RGB")).convert("L").point(lambda v: 255 if v > 10 else 0)
        lit = relight.cle(o_day).point(lambda v: 255 if v >= 64 else 0).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
        m = ImageChops.multiply(diff.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2)), ImageChops.invert(lit))
        night = Image.composite(Image.open(n).convert("RGBA"), orig(b, "nuit"), m)
        night.putalpha(n_day.getchannel("A"))
        night.save(n, "WEBP", quality=90, method=6)
        prov = json.loads((d0 / "provenance.json").read_text())
        k = f"content/village/buildings/{b}/mythic"
        what = {"barn": "golden weathercock cut off, the banners' gold device and trim re-toned to their red, the gable's "
                        "gilded sheaf re-toned to carved oak, gilding pulled toward aged brass",
                "farm": "golden weathercock cut off, gilding pulled toward aged brass",
                "windmill": "gilding (sail spars, finials, ornaments) pulled toward aged brass"}[b]
        prov[f"{k}.jour.webp"]["how"] += (f" G8L-85: {what} (docs/architecture/engine/g8-look/tracks/g8l-85/degild85.py, "
                                          "a local grade, no model call).")
        prov[f"{k}.nuit.webp"]["how"] += (" G8L-85: relit by relight.py from the re-graded day where the day changed and "
                                          "was not lit, the shipped night elsewhere.")
        ecrire_json(d0 / "provenance.json", dict(sorted(prov.items())))
        if b in CUT:
            m = json.loads((d0 / "masks.json").read_text())
            m["masks"]["mythic"] = masque(Image.open(d).getchannel("A"))
            m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                           for f in d0.glob("*.jour.webp"))
            ecrire_json(d0 / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    {"try": try_, "apply": apply}[sys.argv[1]]()
