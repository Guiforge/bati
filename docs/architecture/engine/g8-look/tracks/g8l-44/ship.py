"""G8L-44, second part: the owner's eight picks shipped, and three campfire candidates (not shipped).

    python3 -I ship.py push <building> <attempt>       # 3 Klein seeds of the push, image 1 = the pick on magenta
    python3 -I ship.py spire <attempt>                 # the watchtower's spire from a drawn blockout
    python3 -I ship.py campfire <attempt>              # 3 campfire mythic candidates, image 1 = today's mythic
    python3 -I ship.py apply                           # the eight written into content (see apply())

Pushes, from the owner's notes of 2026-11-26: the four at the village's edge (watchtower, wizard tower, druid grove,
observatory) may rise up to a quarter above their legendary, the four at the heart keep their box, and every step
from legendary to mythic must read at phone size in the level 12 still. The wizard tower's pick already stands 24 %
over its legendary and reads (its coloured dome); the watchtower's cupola did not read at phone size, the farm's
windmill was too small; the druid grove and the observatory grow.
"""
import json, pathlib, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
import importlib.util  # noqa: E402
# this folder's paint.py under another name: it imports G8L-42's own `paint` module itself
_spec = importlib.util.spec_from_file_location("paint44", HERE / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

NAMES = P.NAMES | {"campfire": "campfire, the fire at the heart of the village"}
STYLE = ("Same ink as image 1, hand painted like a Belgian comic, nothing vector: no glow, no rings, no rays, no "
         "sparkles, no coloured lines, no neon. Gold, bronze and copper are painted metal with soft highlights and dark "
         "ink. Muted palette, light from the upper left, soft shadows to the lower right. The background is one flat "
         "untextured pure magenta everywhere, as in image 1.")
PUSH = ("Image 1 is a hand-painted isometric {name} on a flat magenta background, the top rank trophy of a village. "
        "Repaint it the same, with the same ground plot, camera, scale and width, but {change}. " + STYLE)
GROW = {
    "watchtower": "its crown rises much higher: above the parapet a tall open bronze lantern stage with a big fire "
    "burning inside an iron cage, capped by a tall pointed gilded bronze spire with a golden finial that reaches almost "
    "to the top edge of the image; a big golden bell hangs in the lantern stage; long red pennants fly from the four "
    "corners of the parapet; the stone shaft below stays as it is",
    "druid_grove": "its canopy grows taller and fuller: a great crown of white blossom touched with gold rises higher, "
    "almost to the top edge of the image, the gold painted on the petals; the trunk, the stones and the platform stay as "
    "they are",
    "observatory": "its dome rises higher: the gilded brass dome stands on a taller drum ringed with arched windows, and "
    "on top of the dome a small gilded lantern turret with a golden star, the whole a fifth taller than image 1; the "
    "telescope, the tower and the tree stay as they are",
    "farm": "the windmill at the left corner of the plot is much bigger and prouder, as tall as two thirds of the corn "
    "stalk, its broad sails covered in gleaming gold leaf and its cap gilded; the giant corn stalk carries more and "
    "bigger golden ears; nothing is taller than in image 1 and everything stays inside the plot",
}
CAMPFIRE = [
    "a monumental bronze brazier: a great round bronze fire bowl on three lion-footed legs with a big fire burning in "
    "it, logs stacked high beside it, two red banners on poles",
    "a great cauldron: a big iron cauldron hanging from a stout timber tripod bound in bronze over a roaring fire of "
    "logs stacked high, a ring of dressed stones, two red banners on poles, sacks and barrels",
    "a heroes' pyre: a square pyre of logs stacked crosswise burning high inside a ring of carved stones, two tall "
    "bronze torches, long red banners",
]
CAMP = ("Image 1 is a hand-painted isometric campfire on a flat magenta background. Repaint it as the great fire at "
        "the heart of a village at its peak, the proudest version of it: {idea}. Same ground plot, camera and scale; "
        "it stays low and wide: filling its plot, but no more than a third taller than image 1. " + STYLE)


def on_magenta(cut: pathlib.Path, name: str) -> pathlib.Path:
    im = Image.open(cut).convert("RGBA")
    out = P.CACHE / f"in_{name}.png"
    P.on_key(im.crop((0, 0) + P.GEN)).save(out)
    return out


# the picks, from sheet.py's BEST
PICK = {"quarry": "quarry_a3_i1", "watchtower": "watchtower_a1_i1", "druid_grove": "druid_grove_a1_i0",
        "wizard_tower": "wizard_tower_a2_i0", "observatory": "observatory_a1_i0", "barn": "barn_a1_i0",
        "farm": "farm_a2_i1", "armory": "armory_a1_i0"}


# Klein kept image 1's height on every push: the watchtower's spire is given to it as a flat blockout drawn on the pick
SPIRE = [(462, 12), (532, 214), (392, 214)]  # canvas px: apex, right and left foot over the cupola (top today y 115)
BLOCK = ("Image 1 is a hand-painted isometric stone watchtower on a flat magenta background; the flat brown triangle on "
         "its top is only a blockout. Paint the blockout as a tall pointed spire of gilded bronze plates with a golden "
         "finial at its tip, filling exactly the blockout's shape and height, standing on an open bronze lantern stage "
         "with a big fire burning in an iron cage and a golden bell; red pennants at the parapet's corners; the stone "
         "tower below stays exactly as it is. " + STYLE)


def blockout() -> pathlib.Path:
    from PIL import ImageDraw
    im = Image.open(on_magenta(P.CACHE / f"{PICK['watchtower']}.cut.webp", "pick_watchtower")).convert("RGB")
    ImageDraw.Draw(im).polygon(SPIRE, fill=(122, 92, 52))
    out = P.CACHE / "in_watchtower_spire.png"
    im.save(out)
    return out



# ---- apply: the eight written into content ----
SHIP = PICK | {"watchtower": "watchtower_a12_i2", "observatory": "observatory_a11_i0", "farm": "farm_a11_i0"}
# where the night takes the day's colours times relight's warm light (canvas px: cx, cy, rx, ry, gain): the new fire,
# glass and gold, lit as a lamp lights paint; nothing drawn over the picture
GLOW = {
    "watchtower": [(450, 310, 55, 45, 1.5)],  # the fire in the lantern stage
    "wizard_tower": [(414, 170, 62, 58, 1.4)],  # the stained-glass dome
    "observatory": [(408, 450, 135, 45, 1.3), (418, 100, 32, 38, 1.3)],  # the drum's arched windows, the lantern
    "armory": [(532, 135, 70, 62, 1.0)],  # the helm, caught by the tower's light
    "barn": [(480, 45, 30, 30, 1.0)],  # the gilded rooster
    "farm": [(194, 560, 110, 120, 0.9)],  # the gilded sails, by the house's light
}
FARM_YARD = (37.3 / 360, 0.45)  # the farm's earth only came out a little more saturated than its yard (0.53 vs 0.50)


def unpink(im: Image.Image) -> Image.Image:
    """The pink the push round left on the soft ground edge: near the transparent edge (25 px), a pixel whose red and
    blue both stand over its green loses alpha with its pinkness and takes a grey of its value."""
    from PIL import ImageChops, ImageFilter
    a = im.getchannel("A")
    zone = ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(51)))
    px, z = im.load(), zone.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, al = px[x, y]
            p = min(r - g, b - g)
            if al and z[x, y] and p > 6:
                v = (r + g + b) // 3
                px[x, y] = (v, v, v, round(al * max(0.0, 1 - (p - 6) / 30)))
    return im


def glow(b: str, day: Image.Image, night_path: pathlib.Path) -> None:
    from PIL import ImageChops, ImageDraw, ImageFilter
    import relight
    night = Image.open(night_path).convert("RGBA")
    rgb = night.convert("RGB")
    for cx, cy, rx, ry, k in GLOW.get(b, []):
        m = Image.new("L", day.size, 0)
        ImageDraw.Draw(m).ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=235)
        m = m.filter(ImageFilter.GaussianBlur(min(rx, ry) / 3))
        warm = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", day.size, relight.LUEUR)).point(lambda v: min(255, round(v * k)))
        rgb = Image.composite(ImageChops.lighter(rgb, warm), rgb, m)
    out = rgb.convert("RGBA")
    out.putalpha(day.getchannel("A"))
    out.save(night_path, "WEBP", quality=90, method=6)
    assert Image.open(night_path).getchannel("A").tobytes() == day.getchannel("A").tobytes(), f"{b}: night alpha moved"


def apply() -> None:
    sys.path[:0] = [str(P.ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    spec = importlib.util.spec_from_file_location("archery44", HERE / "archery.py")
    A = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(A)
    for b, f in SHIP.items():
        d = P.B / b
        day = unpink(Image.open(P.CACHE / f"{f}.cut.webp").convert("RGBA"))
        if b == "farm":
            A.YARD = FARM_YARD
            day = A.regrade(day)
        old = Image.open(d / "mythic.jour.webp")
        assert day.size == old.size, (b, day.size, old.size)
        day.save(d / "mythic.jour.webp", "WEBP", quality=90, method=6)
        day = Image.open(d / "mythic.jour.webp").convert("RGBA")  # the bytes the game reads, alpha as saved
        relight.ecrire(d / "mythic.jour.webp", d / "mythic.nuit.webp", comme_avant=False)
        glow(b, day, d / "mythic.nuit.webp")
        side = json.loads((P.CACHE / f"{f}.json").read_text())
        prov_path = d / "provenance.json"
        prov = json.loads(prov_path.read_text())
        k = f"content/village/buildings/{b}/mythic"
        prov[f"{k}.jour.webp"] = {
            "model": f"{side['model']} ({side['provider']})", "licence": side["licence"],
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-44/{f}.png (signed original {side['signed_original']['file']})",
            "how": ("G8L-44: the owner's pick of three mythic candidates, a FLUX 3 Image Klein edit of the previous mythic "
                    "(docs/architecture/engine/g8-look/tracks/g8l-44/paint.py and ship.py), keyed from magenta, its front "
                    "corner on the previous mythic's, the pink left on its ground edge taken out" +
                    (", its earth regraded toward the yard's" if b in ("farm", "quarry") else "") + ", WebP q90."),
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-44: rebuilt from the new day" +
                                  (", its new fire, glass or gold warmed by the house light (ship.py GLOW)." if b in GLOW else ".")}
        ecrire_json(prov_path, dict(sorted(prov.items())))
        m = json.loads((d / "masks.json").read_text())
        m["masks"]["mythic"] = masque(day.getchannel("A"))
        m["top"] = min(Image.open(d / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                       for s in ("rough", "solid", "grand", "legendary", "mythic"))
        ecrire_json(d / "masks.json", dict(sorted(m.items())))
        print(json.dumps({b: f, "top": m["top"]}))


if __name__ == "__main__":
    cmd, *args = sys.argv[1:]
    if cmd == "push":
        b, attempt = args[0], int(args[1])
        text = PUSH.format(name=NAMES[b], change=GROW[b])
        P.gen(b, attempt, [0, 1, 2], False, {i: text for i in range(3)}, on_magenta(P.CACHE / f"{PICK[b]}.cut.webp", f"pick_{b}"))
    elif cmd == "spire":
        P.gen("watchtower", int(args[0]), [0, 1, 2], False, {i: BLOCK for i in range(3)}, blockout())
    elif cmd == "campfire":
        P.gen("campfire", int(args[0]), [0, 1, 2], False, {i: CAMP.format(idea=CAMPFIRE[i]) for i in range(3)})
    elif cmd == "apply":
        apply()
