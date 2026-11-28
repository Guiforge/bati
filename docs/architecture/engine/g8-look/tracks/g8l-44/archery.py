"""G8L-44, the owner's one decided swap: the archery range's mythic stage becomes G8L-42's round 2 candidate 1, the
"gallery" (~/.cache/bati-art-loop/iso/g8l-42/archery_a1_c0, already paid for there, not remade).

    python3 -I archery.py apply    # earth regraded, written as mythic.jour.webp, night rebuilt, mask and top, provenance

Then `npm run -s content` (one rebake: the one-light copy, the cast shadow, the generated masks). Like G8L-42's quarry:
Klein's earth is too orange (median hue 26, saturation 0.52) against the yard painted around the plot
(content/village/paint/yards/archery_range.webp, 36.4, 0.40, 0.52): earth pixels are pulled toward the yard's.
The night: relight.py from the new day, alpha equal, with two `opening_mythic_` points of hand.json under the gallery
roof, so relight's lit-opening pass warms the paint there and the trophy reads lit by night.
"""
import colorsys, json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "bld")]
import relight  # noqa: E402
from integrate import ecrire_json, masque  # noqa: E402

A = ROOT / "content" / "village" / "buildings" / "archery_range"
SRC = pathlib.Path.home() / ".cache" / "bati-art-loop" / "iso" / "g8l-42" / "archery_a1_c0"
YARD = (36.4 / 360, 0.40)  # hue, saturation of the yard's earth (measured, value already equal: 0.52 vs 0.54)
# under the gallery roof, canvas px: the bow rack's middle and the back of the hall
OPENINGS = {"opening_mythic_0": [330, 650], "opening_mythic_1": [500, 600]}


def regrade(im: Image.Image) -> Image.Image:
    """Earth (hue 15-34, saturated, mid value) pulled toward the yard's hue and saturation; straw (hue over 34),
    red cloth (under 15), dark timber (value under 0.35) and painted lights stay as painted."""
    px = im.load()
    th, ts = YARD
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            wh = 1.0 if 15 / 360 <= h <= 34 / 360 else 0.0
            w = wh * min(1.0, max(0.0, (s - 0.3) / 0.1)) * min(1.0, max(0.0, (v - 0.35) / 0.08))
            if w == 0 or v > 0.88:
                continue
            nh = h + (th - h) * 0.8 * w
            ns = s + (min(s, ts) - s) * 0.8 * w  # never more saturated
            nr, ng, nb = colorsys.hsv_to_rgb(nh, ns, v)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return im


def lantern_light(day: Image.Image) -> None:
    """relight's lit-opening pass only lifts paint that is warm by night, and the gallery's back wall is grey stone:
    the hall stays dark. So the night takes the day's own colours times the family's warm light (relight's LUEUR)
    under the roof, fading over a soft ellipse around the openings (lighten only), as if lanterns hung there. The
    painting's texture carries it: nothing is drawn over it. Alpha kept."""
    nuit_path = A / "mythic.nuit.webp"
    night = Image.open(nuit_path).convert("RGBA")
    m = Image.new("L", day.size, 0)
    d = ImageDraw.Draw(m)
    for x, y in OPENINGS.values():
        d.ellipse((x - 140, y - 90, x + 140, y + 90), fill=235)
    m = m.filter(ImageFilter.GaussianBlur(35))
    # x1.3: a lamp reads brighter than the sun-lit wall it stands by, as relight's GAIN does for a kept light
    warm = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", day.size, relight.LUEUR)).point(lambda v: min(255, round(v * 1.3)))
    rgb = Image.composite(ImageChops.lighter(night.convert("RGB"), warm), night.convert("RGB"), m)
    out = rgb.convert("RGBA")
    out.putalpha(day.getchannel("A"))
    out.save(nuit_path, "WEBP", quality=90, method=6)
    assert Image.open(nuit_path).getchannel("A").tobytes() == day.getchannel("A").tobytes(), "night alpha moved"


def apply() -> None:
    day = regrade(Image.open(f"{SRC}.cut.webp").convert("RGBA"))
    assert day.size == (896, 1152), day.size
    day.save(A / "mythic.jour.webp", "WEBP", quality=90, method=6)
    hand = json.loads((A / "hand.json").read_text())
    hand["points"] = dict(sorted({**hand["points"], **OPENINGS}.items()))
    ecrire_json(A / "hand.json", hand)
    relight.ecrire(A / "mythic.jour.webp", A / "mythic.nuit.webp", comme_avant=False)
    lantern_light(day)
    prov_path = A / "provenance.json"
    prov = json.loads(prov_path.read_text())
    side = json.loads(SRC.with_suffix(".json").read_text())
    origin = (f"~/.cache/bati-art-loop/iso/g8l-42/archery_a1_c0.png (signed original {side['signed_original']['file']})")
    k = "content/village/buildings/archery_range/mythic"
    prov[f"{k}.jour.webp"] = {
        "model": f"{side['model']} ({side['provider']})", "derived_from": origin, "licence": side["licence"],
        "how": ("G8L-44: the owner's pick of G8L-42's round 2, candidate 1 (the gallery), a FLUX 3 Image Klein edit "
                "(docs/architecture/engine/g8-look/tracks/g8l-42/paint.py, archery/cut-archery), keyed from magenta, "
                "fitted on the previous mythic's width and front corner, its earth regraded toward the yard's "
                "(docs/architecture/engine/g8-look/tracks/g8l-44/archery.py), WebP q90."),
    }
    prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"],
                              "how": relight.RELIT + " G8L-44: rebuilt from the gallery's day, two lit openings under "
                              "its roof (hand.json opening_mythic_0 and _1)."}
    ecrire_json(prov_path, dict(sorted(prov.items())))
    m = json.loads((A / "masks.json").read_text())
    m["masks"]["mythic"] = masque(day.getchannel("A"))
    stages = ["rough", "solid", "grand", "legendary", "mythic"]
    m["top"] = min(Image.open(A / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for s in stages)
    ecrire_json(A / "masks.json", dict(sorted(m.items())))
    print(json.dumps({"top": m["top"], "box": day.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()}))


if __name__ == "__main__":
    assert sys.argv[1:] == ["apply"], __doc__
    apply()
