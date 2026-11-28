"""G8L-85 item 3: the keep stands on grass. Every keep stage was painted on a square paved slab whose front corner ran
past the tower's 1 x 1 plot and over the forest canopy below the wall. No model call: the slab is cut off just below
the tower's foot (an ellipse round the base, measured per stage on a grid), the few stones kept under the wall are
darkened as its foot, and a soft contact shadow is laid under the tower, painted into the same file, day and night.
The tower, its anchor and the canvas do not move.

    python3 -I keep85.py try      # into the work dir, plus a before/after sheet
    python3 -I keep85.py apply    # day and night written, masks, provenance
"""
import json, math, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
D = ROOT / "content/village/buildings/keep"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-85"
ORIG = WORK / "orig/keep"
# the wall's foot per stage (canvas 576 x 1024): centre x, the side points' y, half width, the front point's y
FOOT = {"keep_base": (286, 845, 125, 872), "keep_roofed": (289, 837, 112, 869), "keep_full": (288, 837, 128, 869),
        "keep_hoard": (290, 848, 130, 872), "keep": (292, 835, 134, 873)}
KEEP_BELOW = 7   # px of ground kept under the wall's foot line
FADE = 6         # px the cut fades over
SHADOW = (24, 22, 20)
SHADOW_A = {"jour": 150, "nuit": 170}


def foot_y(stage: str, x: float) -> float:
    cx, cy, rx, fy = FOOT[stage]
    u = (x - cx) / rx
    # past the wall's sides only slab is painted at the foot's height: cut it higher there
    return cy + (fy - cy) * math.sqrt(max(0.0, 1 - u * u)) if abs(u) < 1 else cy - 30


def cut(stage: str, size) -> Image.Image:
    """L: 255 above the foot line plus KEEP_BELOW, fading to 0 over FADE px below it."""
    w, h = size
    m = Image.new("L", size, 0)
    px = m.load()
    for x in range(w):
        y0 = foot_y(stage, x) + KEEP_BELOW
        for y in range(h):
            t = (y0 + FADE - y) / FADE
            px[x, y] = 255 if t >= 1 else (0 if t <= 0 else round(255 * t))
    return m


def footband(stage: str, size) -> Image.Image:
    """L: the strip of kept slab under the wall's foot, darkened into the foot."""
    w, h = size
    m = Image.new("L", size, 0)
    px = m.load()
    cx, cy, rx, fy = FOOT[stage]
    for x in range(max(0, cx - rx - 20), min(w, cx + rx + 20)):
        y0 = foot_y(stage, x) - 3
        for y in range(int(y0), min(h, int(y0) + KEEP_BELOW + FADE + 4)):
            px[x, y] = 255
    return m.filter(ImageFilter.GaussianBlur(2))


def shadow(stage: str, size, alpha: int) -> Image.Image:
    cx, cy, rx, fy = FOOT[stage]
    ry = fy - cy
    s = Image.new("L", size, 0)
    ImageDraw.Draw(s).ellipse((cx - rx - 10, cy - ry - 4, cx + rx + 22, fy + 16), fill=alpha)
    return s.filter(ImageFilter.GaussianBlur(9))


def trimmed(stage: str, kind: str) -> Image.Image:
    f = ORIG / f"{stage}.{kind}.webp"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        Image.open(D / f"{stage}.{kind}.webp").save(f, lossless=True)
    im = Image.open(f).convert("RGBA")
    a = ImageChops.multiply(im.getchannel("A"), cut(stage, im.size))
    rgb = im.convert("RGB")
    dark = rgb.point(lambda v: round(v * 0.55))
    rgb = Image.composite(dark, rgb, footband(stage, im.size))
    body = rgb.convert("RGBA")
    body.putalpha(a)
    out = Image.new("RGBA", im.size, SHADOW + (0,))
    out.putalpha(shadow(stage, im.size, SHADOW_A[kind]))
    out.alpha_composite(body)
    return out


def try_() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (5 * 300, 2 * 300), (70, 90, 60))
    for k, s in enumerate(FOOT):
        new = trimmed(s, "jour")
        new.save(WORK / f"keep85_{s}.jour.webp", "WEBP", lossless=True)
        trimmed(s, "nuit").save(WORK / f"keep85_{s}.nuit.webp", "WEBP", lossless=True)
        for r, im in enumerate((Image.open(ORIG / f"{s}.jour.webp").convert("RGBA"), new)):
            c = im.crop((60, 700, 520, 1000)).resize((300, 196), Image.LANCZOS)
            sheet.paste(c, (k * 300, r * 300 + 50), c)
    sheet.save(WORK / "keep85_try.jpg", quality=88)


def apply() -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    from integrate import ecrire_json, masque
    prov = json.loads((D / "provenance.json").read_text())
    m = json.loads((D / "masks.json").read_text())
    for s in FOOT:
        for kind in ("jour", "nuit"):
            Image.open(WORK / f"keep85_{s}.{kind}.webp").save(D / f"{s}.{kind}.webp", "WEBP", quality=90, method=6)
            k = f"content/village/buildings/keep/{s}.{kind}.webp"
            prov[k]["how"] += (" G8L-85: the paved slab cut just below the tower's foot (it ran past the plot over the "
                               "forest), the stones kept under the wall darkened, a soft contact shadow painted under "
                               "the tower (docs/architecture/engine/g8-look/tracks/g8l-85/keep85.py, no model call).")
        m["masks"][s] = masque(Image.open(D / f"{s}.jour.webp").getchannel("A"))
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    {"try": try_, "apply": apply}[sys.argv[1]]()
