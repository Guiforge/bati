"""G8L-94 lot 2: the armory's grand night without its painted disc. The shipped night kept a Klein-lit interior under
three round discs (relight.ecrire, points lit_grand_*) and bloomed it (relight.fenetres): a bright oval over the shields.
One square crop of the shipped night (image 1) with the day crop beside it (image 2) goes to OpenAI
(gpt-image-2.6-sunburst, oai.py, this task's ledger); only the doorway's interior (and the dark smudge on the wall left of
it) is pasted back under a feathered mask, the alpha untouched. The night is not rebuilt by relight.py afterwards (that
would bring the disc back).

    python3 -I armory94.py paint <c>
    python3 -I armory94.py try <c>     # pasted into the work dir, plus a before/after sheet
    python3 -I armory94.py apply <c>
"""
import json, pathlib, sys
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402

D = ROOT / "content/village/buildings/armory"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-94"
CROP = (320, 576, 768, 1024)  # px of the 896 x 1152 painting
SIDE = 1024
# the doorway's interior under the roof, down to the threshold, between the left post and the door's inner edge; and
# the dark smudge left of the outside red shield
PASTE = [[(438, 702), (520, 668), (612, 636), (614, 902), (560, 924), (470, 924), (438, 906)],
         [(380, 784), (424, 784), (424, 846), (380, 846)]]
BLOOM = (585, 745, 115)  # px centre and radius: the old discs' bloom (lit_grand_0, 2, 3) on the roof, post and door
FEATHER = 12

PROMPT = (
    "Image 1 is a crop of the NIGHT version of a hand-painted open wooden armory shed from an isometric dark-fantasy "
    "village game; image 2 is the same crop by day, for what each thing is. Repaint image 1 so the inside of the open "
    "doorway is lit low and warm by a small oil lantern hanging out of sight under the roof: soft warm orange light "
    "falling on the back wall planks, on the hanging plain round shields (their red as in image 2, nothing painted on "
    "them), on the helmets and the swords on the rack, and on the two empty mail armour stands, the light fading into "
    "dark warm brown shadow toward the corners and the floor. The light has no visible round shape: no glowing disc, no "
    "oval, no bloom, no halo, no lens flare, no white; the brightest paint is a warm orange on the shields' rims and "
    "the mail. Everything outside the doorway stays as in image 1: the moonlit blue-grey walls, roof, door, the shields "
    "on the outside wall, the ground. Same drawing, same camera, same scale, nothing moved or added. Hand painted and "
    "inked like a Belgian comic, thin dark-brown ink lines, nothing 3D-rendered. No text, no letters, no people, no "
    "figure, no emblem, no animal. The flat grey background stays flat grey.")


def cell(kind: str) -> Image.Image:
    im = Image.open(D / f"grand.{kind}.webp").convert("RGBA")
    bg = Image.new("RGBA", im.size, (128, 128, 128, 255))
    bg.alpha_composite(im)
    return bg.crop(CROP).convert("RGB").resize((SIDE, SIDE), Image.LANCZOS)


def paint(c: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    ins = [WORK / "armory_in_nuit.png", WORK / "armory_in_jour.png"]
    cell("nuit").save(ins[0])
    cell("jour").save(ins[1])
    res = oai.call(WORK / f"armory_c{c}.png", PROMPT, ins, f"{SIDE}x{SIDE}", "high", "medium")
    print(json.dumps(res)[:300])


def mask(size) -> Image.Image:
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for pg in PASTE:
        d.polygon(pg, fill=255)
    x, y, r = BLOOM
    d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return m.filter(ImageFilter.GaussianBlur(FEATHER))


def pasted(c: int) -> Image.Image:
    ship = Image.open(D / "grand.nuit.webp").convert("RGBA")
    new = Image.open(WORK / f"armory_c{c}.png").convert("RGB").resize(
        (CROP[2] - CROP[0], CROP[3] - CROP[1]), Image.LANCZOS)
    # the repaint's grade brought to the shipped night's outside the mask (a gain per channel, medians of the opaque crop)
    m = mask(ship.size).crop(CROP).point(lambda v: 255 if v == 0 else 0)
    m = Image.composite(m, Image.new("L", m.size, 0), ship.crop(CROP).getchannel("A").point(lambda v: 255 if v > 250 else 0))
    med = lambda im, ch: sorted(v for v, k in zip(im.getchannel(ch).getdata(), m.getdata()) if k)[m.histogram()[255] // 2]  # noqa: E731
    old = ship.crop(CROP).convert("RGB")
    gain = [med(old, ch) / max(1, med(new, ch)) for ch in "RGB"]
    print("gain", [round(g, 3) for g in gain])
    new = Image.merge("RGB", [new.getchannel(ch).point(lambda v, g=g: min(255, round(v * g))) for ch, g in zip("RGB", gain)])
    full = ship.convert("RGB")
    full.paste(new, CROP[:2])
    out = Image.composite(full, ship.convert("RGB"), mask(ship.size)).convert("RGBA")
    out.putalpha(ship.getchannel("A"))
    return out


def try_(c: int) -> None:
    out = pasted(c)
    out.save(WORK / f"armory_c{c}_nuit.webp", "WEBP", lossless=True)
    ship = Image.open(D / "grand.nuit.webp").convert("RGBA")
    sheet = Image.new("RGB", ((CROP[2] - CROP[0]) * 2, CROP[3] - CROP[1]), (128, 128, 128))
    for i, im in enumerate((ship, out)):
        bg = Image.new("RGBA", im.size, (128, 128, 128, 255))
        bg.alpha_composite(im)
        sheet.paste(bg.crop(CROP).convert("RGB"), (i * (CROP[2] - CROP[0]), 0))
    sheet.save(WORK / f"armory_c{c}_cmp.jpg", quality=88)
    print(WORK / f"armory_c{c}_cmp.jpg")


def apply(c: int) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    from integrate import ecrire_json
    ship = Image.open(D / "grand.nuit.webp")
    WORK.joinpath("orig").mkdir(parents=True, exist_ok=True)
    if not (WORK / "orig/armory_grand.nuit.webp").exists():
        ship.save(WORK / "orig/armory_grand.nuit.webp", lossless=True)
    out = pasted(c)
    out.save(D / "grand.nuit.webp", "WEBP", quality=90, method=6)
    assert Image.open(D / "grand.nuit.webp").getchannel("A").tobytes() == \
        Image.open(D / "grand.jour.webp").getchannel("A").tobytes(), "alpha differs from the day"
    prov = json.loads((D / "provenance.json").read_text())
    k = "content/village/buildings/armory/grand.nuit.webp"
    prov[k]["how"] += (
        f" G8L-94: the doorway's Klein-lit disc and its bloom (a bright oval over the shields) repainted as a low warm "
        f"lantern light inside the shed by {oai.MODEL} (docs/architecture/engine/g8-look/tracks/g8l-94/armory94.py, "
        f"candidate c{c}, image 1 the shipped night crop, image 2 the day crop), graded to the shipped night by a gain per channel, pasted only under PASTE and the BLOOM disc "
        f"with a {FEATHER} px feather, alpha unchanged; not relit afterwards.")
    ecrire_json(D / "provenance.json", prov)


if __name__ == "__main__":
    cmd, c = sys.argv[1], int(sys.argv[2])
    {"paint": paint, "try": try_, "apply": apply}[cmd](c)
