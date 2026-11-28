"""G8L-58: the low ranks (rough and solid) of a building repainted by OpenAI (gpt-image-2.6-sunburst), each with its own
silhouette and one note of colour, as believable ancestors of its grand stage.

    python3 -I lowranks.py paint <building> <c> [complexity]   # one call: rough and solid side by side on magenta
    python3 -I lowranks.py cut <building> <c>                   # keyed, scaled back, registered on the shipped stage
    python3 -I lowranks.py apply <building> <c> <stage>[,...]   # day written, night by relight.py, masks, provenance

Image 1 is the shipped rough and solid side by side, each cut to BOX of its 896-wide canvas (1792 x 832, sent as is).
Image 2 is the shipped grand alone on magenta: what the building becomes, for its hand and its accent. Each cut is
shifted by the integer offset that best lays it on its shipped stage's alpha, so the plot, anchor and door cells stay;
the silhouette above may change. Candidates live in ~/.cache/bati-art-loop/iso/g8l-58.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402

_spec = importlib.util.spec_from_file_location("paint44", HERE.parent / "g8l-44" / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-58"
B = ROOT / "content/village/buildings"
STAGES = ["rough", "solid"]
BOX = (0, 288, 896, 1120)
W, H = BOX[2] - BOX[0], BOX[3] - BOX[1]

COMMON = (
    "Image 1 shows the same building of an isometric dark-fantasy village game at its two lowest ranks, left rank 1, "
    "right rank 2, each alone on flat magenta. Image 2 shows what that building becomes at rank 3. Every building is a "
    "trophy the player earned by training: even the first rank must have its own silhouette, one clear note of colour, "
    "and be nameable at a glance from far away, and rank 2 must look clearly better than rank 1, while both stay "
    "humbler, smaller and plainer than image 2. Repaint both in the hand of image 2: hand painted and inked like a "
    "Belgian comic, nothing vector, nothing 3D-rendered, thin broken dark-brown ink lines, never a thick black outline, "
    "painted light from the upper left, muted earthy palette with the one accent colour. Keep each building exactly "
    "where it is in image 1, standing on the same ground plot with the same front corner, the same camera, angle and "
    "scale. ")
TAIL = (" At the foot of each, trodden earth and a soft contact shadow, as in image 1. No text, no letters, no people. "
        "The background stays one flat untextured pure magenta (#FF00FF) everywhere around the buildings, no halo, no "
        "shadow on the magenta.")
BRIEF = {
    "heroes_hall": (
        "This is the Heroes' Hall, the heart of the village, where the player's story starts. Left, rank 1: a humble "
        "but proud first lodge, the clear chief of a small camp: a long low lodge of rough split logs under a steep "
        "dark thatch and turf roof with crossed carved gable beams, broader and taller than a hut and filling most of "
        "its ground plot, a wide open doorway with warm firelight inside; on a carved post at its front corner a big "
        "round wooden shield painted deep crimson red with a simple gold wolf head, and a long crimson banner hanging "
        "from the front gable. Rough logs, no stone, no glass windows. Right, rank 2: keep this timber hall's shape, "
        "size and stone footing almost as it is, warm its wood to a honey brown, and give it the same crimson and gold "
        "wolf shield over the door and its crimson banner, clearly readable."),
    "forge": (
        "This is the forge. Left, rank 1: a small open smithy: a squat fieldstone hearth whose mouth glows bright orange, "
        "a short soot-black clay chimney with a smoke-stained top, an anvil on a tree stump, a rough plank roof on two "
        "posts over it, a quench barrel. Right, rank 2: a timber smithy open at the front on a low stone base, a big "
        "stone hearth glowing orange inside, a tall soot-blackened stone chimney rising clearly above its roof, an "
        "anvil, tongs and hammers on the wall, a stack of charcoal sacks. The glowing orange mouth and the black "
        "chimney are what you name it by."),
    "armory": (
        "This is the armory. Left, rank 1: a small lean-to shed of grey weathered planks with, against its front, a "
        "wooden rack of round shields each painted a different strong colour with a simple device: one dull cobalt blue, "
        "one ochre yellow, one deep red, one green; a few spears in a barrel, a helmet on a post. Right, rank 2: a "
        "sturdier timber armory on a low stone base, its front wall hung with a row of those painted round shields in "
        "distinct colours (cobalt blue, ochre yellow, deep red, green), a rack of spears and a mail shirt on a stand, "
        "a cobalt blue pennant on a short pole at the roof. The coloured shields are what you name it by."),
    "archery_range": (
        "This is the archery range. Left, rank 1: two round straw butt targets on wooden easels, painted with bold red "
        "and white rings and a yellow centre, a small lean-to of planks with a rack of bows and a quiver barrel, a "
        "mustard yellow pennant on a pole. Right, rank 2: the plank shooting shed with its bow racks, three bigger "
        "painted straw targets with bold red, white and yellow rings in a row in front, hay bales, a mustard yellow "
        "pennant on a pole. The painted targets are what you name it by."),
    "tent": (
        "This is the adventurer's tent. Left, rank 1: the same small A-frame lean-to of hides and poles on its plot, "
        "with a long band of dyed cloth in a deep teal blue stitched across the hide and a teal rag tied to the ridge "
        "pole, a small fire ring and a bedroll. Right, rank 2: the same canvas tent with its pennant, its canvas "
        "trimmed with the same deep teal blue band along the hem and the door flaps. The teal band is what you name "
        "it by."),
    "training_dummy": (
        "This is the training yard. Left, rank 1: keep it almost as it is, a straw dummy on a post with a bucket helmet "
        "and a wooden sword, a small rack; tie a short mustard yellow rag to the dummy's arm. Right, rank 2: the small "
        "fenced yard with its plank shed, its straw dummies standing proud in the yard with painted white and red "
        "targets on their chests, a wooden sword rack, and a mustard yellow pennant on a pole at the shed. The straw "
        "dummies and the yellow pennant are what you name it by."),
}
# the second candidate of a building reads its "#2" brief when it has one (another take on the same rank)
BRIEF["heroes_hall#2"] = (
    "This is the Heroes' Hall, the heart of the village, where the player's story starts. Left, rank 1: the clear "
    "chief of a small camp, humble but proud: a LONG low longhouse of rough split logs, about twice as long as the "
    "shed of image 1, its length running along the right edge of the ground plot so that it fills two thirds of the "
    "plot, under a steep dark thatch and turf roof with crossed carved gable beams; one gable faces the viewer with a "
    "wide open doorway and warm firelight inside; beside the door a tall carved post holding a big round wooden shield "
    "painted deep crimson red with a simple gold wolf head, and a long crimson banner hanging from the gable. "
    "Weathered grey-brown wood, never orange. Rough logs, no stone, no glass windows. Right, rank 2: keep this timber "
    "hall's shape, size and stone footing as it is, its wood weathered brown, and give it the same crimson and gold "
    "wolf shield over the door and a crimson banner, clearly readable.")
BRIEF["archery_range#2"] = BRIEF["archery_range"].replace(
    "three bigger painted straw targets with bold red, white and yellow rings in a row in front",
    "two painted straw targets with red, white and yellow rings in front, no bigger than those of image 2")
# the hall's rough is the camp's chief from day one: its cut is grown about the stage anchor (the plot's front corner
# stays put), filling more of its 3 x 3 plot while staying lower than the solid
SCALE = {("heroes_hall", "rough"): 1.2}
GREY = " The wood stays weathered grey-brown like image 2, never orange."


def prompt(b: str, c: int) -> str:
    return COMMON + (BRIEF.get(f"{b}#2", BRIEF[b] + GREY) if c % 2 else BRIEF[b]) + TAIL


def cell(b: str, s: str) -> Image.Image:
    out = Image.new("RGBA", (W, H), (255, 0, 255, 255))
    out.alpha_composite(Image.open(B / b / f"{s}.jour.webp").convert("RGBA").crop(BOX))
    return out


def sheet_in(b: str) -> pathlib.Path:
    out = Image.new("RGBA", (W * 2, H), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        out.alpha_composite(cell(b, s), (k * W, 0))
    dest = WORK / f"in_{b}.png"
    out.convert("RGB").save(dest)
    ref = Image.new("RGBA", (W, H + 192), (255, 0, 255, 255))
    ref.alpha_composite(Image.open(B / b / "grand.jour.webp").convert("RGBA").crop((0, BOX[1] - 192, 896, BOX[3])))
    ref.convert("RGB").save(WORK / f"ref_{b}.png")
    return dest


def paint(b: str, c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    i1 = sheet_in(b)
    res = oai.call(WORK / f"{b}_c{c}.png", prompt(b, c), [i1, WORK / f"ref_{b}.png"], f"{W * 2}x{H}",
                   "high", complexity)
    print(json.dumps(res)[:300])


def keyed(im: Image.Image) -> Image.Image:
    """Laid on magenta first (the model may answer transparent), then G8L-44's measured magenta key."""
    if im.mode == "RGBA":
        bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
        bg.alpha_composite(im)
        im = bg
    return P.key(im.convert("RGB"))


def best_shift(a: Image.Image, ref: Image.Image, r: int = 20) -> tuple[int, int]:
    """The integer shift (within r px) that lays alpha `a` best on `ref` (coarse, then refined), as in G8L-54."""
    def score(dx, dy, s):
        sh = ImageChops.offset(a, dx, dy)
        return sum(ImageChops.multiply(sh, ref).resize((ref.width // s, ref.height // s), Image.BOX).getdata())

    best = max(((dx, dy) for dx in range(-r, r + 1, 2) for dy in range(-r, r + 1, 2)), key=lambda d: score(*d, 4))
    return max(((best[0] + i, best[1] + j) for i in (-1, 0, 1) for j in (-1, 0, 1)), key=lambda d: score(*d, 2))


def defringe(im: Image.Image) -> Image.Image:
    """The key's soft rim keeps a lilac cast (red and blue over green) that despill's 25 misses: any such pixel that is
    not fully opaque takes the grey of its value."""
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, bl, a = px[x, y]
            if 0 < a < 250 and r > g + 6 and bl > g + 6:
                v = (r + g + bl) // 3
                px[x, y] = (v, v, v, a)
    return im


def cut(b: str, c: int) -> None:
    src = Image.open(WORK / f"{b}_c{c}.png").resize((W * 2, H), Image.LANCZOS)
    log = {}
    for k, s in enumerate(STAGES):
        ship = Image.open(B / b / f"{s}.jour.webp")
        piece = keyed(src.crop((k * W, 0, (k + 1) * W, H)))
        canvas = Image.new("RGBA", ship.size, (0, 0, 0, 0))
        canvas.paste(piece, BOX[:2])
        ref = ship.getchannel("A").point(lambda v: 255 if v > 128 else 0)
        dx, dy = best_shift(canvas.getchannel("A").point(lambda v: 255 if v > 128 else 0), ref)
        canvas = ImageChops.offset(canvas, dx, dy)
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = Image.composite(P.despill(canvas.copy()), canvas, edge)
        canvas = defringe(canvas)
        if f := SCALE.get((b, s)):
            ax, ay = json.loads((B / b / "building.json").read_text())["stages"][s]["anchor"]
            big = canvas.resize((round(canvas.width * f), round(canvas.height * f)), Image.LANCZOS)
            canvas = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
            canvas.paste(big, (round(ax - ax * f), round(ay - ay * f)), big)
        canvas.save(WORK / f"{b}_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        log[s] = {"shift": [dx, dy], "bbox": canvas.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()}
    print(json.dumps(log))


def apply(b: str, c: int, stages: list[str]) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    d0 = B / b
    prov = json.loads((d0 / "provenance.json").read_text())
    m = json.loads((d0 / "masks.json").read_text())
    for s in stages:
        d = d0 / f"{s}.jour.webp"
        Image.open(WORK / f"{b}_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        relight.ecrire(d, d0 / f"{s}.nuit.webp", comme_avant=False)
        k = f"content/village/buildings/{b}/{s}"
        prov[f"{k}.jour.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-58/{b}_c{c}.png (image 1: the shipped rough and solid side "
                            "by side on magenta, image 2: the shipped grand)",
            "how": ("G8L-58: the low ranks repainted on one sheet with their own silhouette and accent "
                    "(docs/architecture/engine/g8-look/tracks/g8l-58/lowranks.py, prompt in COMMON + BRIEF + TAIL), "
                    "keyed, registered on the shipped stage's alpha"
                    + (f", grown {SCALE[b, s]} times about the stage anchor" if (b, s) in SCALE else "") + ", WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-58: rebuilt from the new day."}
        m["masks"][s] = masque(Image.open(d).getchannel("A"))
    m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for f in d0.glob("*.jour.webp"))
    ecrire_json(d0 / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(d0 / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, b, c, *rest = sys.argv[1:]
    {"paint": lambda: paint(b, int(c), *rest), "cut": lambda: cut(b, int(c)),
     "apply": lambda: apply(b, int(c), rest[0].split(","))}[cmd]()
