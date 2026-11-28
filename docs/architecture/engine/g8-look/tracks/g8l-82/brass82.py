"""G8L-82 item 6: the keep's level 12 cones from tan to warm brass, a local colour grade under a feathered mask (no model call).

    python3 -I brass82.py try      # writes ~/.cache/bati-art-loop/iso/g8l-82/keep_brass.webp and a before/after crop
    python3 -I brass82.py apply    # day written into content/, night by G8L-68's keep68.night from G8L-75's points

Only the cone, the turret cone, the spire and its orb are touched: alpha, outline and every pixel outside the mask stay
as G8L-75 painted them, so the silhouette and the 159 dp height do not move.
"""
import colorsys, importlib.util, json, pathlib, sys
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
D = ROOT / "content/village/buildings/keep"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-82"
ORIG = WORK / "orig"

# canvas polygons (576 x 1024, G8L-75's keep): main cone above the crenels, turret cone, spire and orb
CONE = [(288, 108), (172, 270), (404, 270)]
TURRET = [(440, 222), (396, 334), (488, 334)]
SPIRE = (278, 10, 298, 122)


def mask(size) -> Image.Image:
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    d.polygon(CONE, fill=255)
    d.polygon(TURRET, fill=255)
    d.rectangle(SPIRE, fill=255)
    return m.filter(ImageFilter.GaussianBlur(3))


def grade(px):
    r, g, b, a = px
    if a == 0:
        return px
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    # ink and deep shade keep their value; tan and moss go to brass (hue ~40 deg), richer the lighter they are
    h2 = 0.105 - 0.02 * (1 - l) if l > 0.12 else h  # deeper tones lean copper, lit ones brass
    s2 = min(0.78, max(s, 0.25) * 1.3 + 0.08) if l > 0.12 else s
    l2 = 0.08 + (l - 0.12) * 0.88 if l > 0.12 else l
    if l > 0.74:  # the few top-lit tile edges: bright warm highlights
        l2, s2, h2 = min(0.9, l * 1.05), 0.9, 0.125
    rr, gg, bb = colorsys.hls_to_rgb(h2, l2, s2)
    return (round(rr * 255), round(gg * 255), round(bb * 255), a)


def brass(day: Image.Image) -> Image.Image:
    graded = day.copy()
    graded.putdata([grade(p) for p in day.get_flattened_data()])
    out = Image.composite(graded, day, mask(day.size))
    out.putalpha(day.getchannel("A"))
    return out


def try_() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    ORIG.mkdir(exist_ok=True)
    src = ORIG / "keep.jour.webp"
    if not src.exists():
        Image.open(D / "keep.jour.webp").save(src, lossless=True)
    day = Image.open(src).convert("RGBA")
    out = brass(day)
    out.save(WORK / "keep_brass.webp", "WEBP", quality=92, method=6)
    pair = Image.new("RGBA", (952, 420), (60, 70, 60, 255))
    pair.alpha_composite(day.crop((100, 0, 576, 420)), (0, 0))
    pair.alpha_composite(out.crop((100, 0, 576, 420)), (476, 0))
    pair.convert("RGB").save(WORK / "keep_brass_pair.png")


def apply() -> None:
    spec = importlib.util.spec_from_file_location("keep68", HERE.parent / "g8l-68/keep68.py")
    k68 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(k68)
    pts = json.loads((HERE.parent / "g8l-75/points75.json").read_text())
    day = Image.open(WORK / "keep_brass.webp").convert("RGBA")
    assert day.getchannel("A").tobytes() == Image.open(ORIG / "keep.jour.webp").getchannel("A").tobytes()
    day.save(D / "keep.jour.webp", "WEBP", quality=90, method=6)
    day = Image.open(D / "keep.jour.webp").convert("RGBA")
    src = [(*v, 0.6 if "lit" in n else 1.2) for n, v in pts["keep"].items() if n.endswith("_keep")]
    k68.night(day, src).save(D / "keep.nuit.webp", "WEBP", quality=90, method=6)
    assert Image.open(D / "keep.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
    prov = json.loads((D / "provenance.json").read_text())
    k = "content/village/buildings/keep/keep"
    how = (" G8L-82: its cones, spire and orb graded from tan to warm brass with bright top-lit highlights under a "
           "feathered mask (docs/architecture/engine/g8-look/tracks/g8l-82/brass82.py), alpha and outline unchanged.")
    prov[f"{k}.jour.webp"]["how"] += how
    prov[f"{k}.nuit.webp"]["how"] += " G8L-82: rebuilt from the brass day."
    (D / "provenance.json").write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    {"try": try_, "apply": apply}[sys.argv[1]]()
