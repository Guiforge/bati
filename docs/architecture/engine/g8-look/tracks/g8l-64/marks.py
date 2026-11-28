"""G8L-64: the map's two painted marks, made once (OpenAI gpt-image-2.6-sunburst, one sheet on magenta): the ready badge
(a hammer on a small shield) and the rank plaque in five materials, one per stage.

    python3 -I marks.py paint <c>    # one call; image 1 is a crop of the level 6 day still, for the hand only
    python3 -I marks.py cut <c>      # keyed (its own alpha, else G8L-44's magenta key), cut per cell, trimmed, written to assets/images/village/marks

Night plaques are the day ones darkened and cooled (the plaque is drawn over the night veil, so it carries its own night).
Candidates live in ~/.cache/bati-art-loop/iso/g8l-64.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageEnhance

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402

_spec = importlib.util.spec_from_file_location("paint44", HERE.parent / "g8l-44" / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-64"
OUT = ROOT / "assets/images/village/marks"
REF = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
SIZE = (1536, 1024)
# cells, row by row: three across, two down
NAMES = ["pin", "rough", "solid", "grand", "legendary", "mythic"]
PIN_H = 144  # px tall (36 screen dp at 4x)
PLAQUE_W = 96  # px wide (16 map dp at 6x)

PROMPT = (
    "Image 1 is only a reference for the painting hand: ink line, colour, light from the upper left. Do not copy its "
    "content. Paint a new sprite sheet of six small separate objects for the same hand-painted dark-fantasy village "
    "game, on one flat untextured pure magenta (#FF00FF) background, no shadow and no halo on the magenta. The objects "
    "sit in two rows of three, each centred in its own third of the row, small, with wide magenta space round each, "
    "none touching.\n"
    "Top row, left: a small heraldic heater shield seen straight from the front, its face a deep dark iron, almost "
    "black, with a single gold smith's hammer painted on it, head up, slightly tilted; a thin gold rim and a thick dark "
    "brown-black inked outline round the whole shield. Simple and bold, readable when tiny.\n"
    "The five other objects are the same little marker plaque in five materials, all exactly the same size and "
    "silhouette: a low wide rectangular tablet with rounded top corners, standing upright on two short stubby feet, "
    "seen from the front and a little from above, its front face flat, plain and EMPTY (no text, no letters, no "
    "numbers, no symbols, no marks), framed by a narrow raised rim, an inked outline round it.\n"
    "Top row, middle: rough weathered wooden plank, bark on its edges, lashed with a twist of rope.\n"
    "Top row, right: dark forged iron plate with a rivet in each corner.\n"
    "Bottom row, left: warm bronze, a little green patina in the rim.\n"
    "Bottom row, middle: bright silver, cool and clean.\n"
    "Bottom row, right: polished gold with a fine engraved border, the richest of the five, one small bright glint on "
    "its upper corner.\n"
    "Muted, desaturated colours as in image 1, soft painted shading, no glossy render, no 3D look."
)


def paint(c: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    assert REF, "give the reference still as the third argument"
    ref = WORK / "ref.png"
    im = Image.open(REF).convert("RGB")
    w, h = im.size
    im.crop((0, int(h * 0.18), w, int(h * 0.18) + w)).resize((1024, 1024), Image.LANCZOS).save(ref)
    res = oai.call(WORK / f"marks_c{c}.png", PROMPT, [ref], f"{SIZE[0]}x{SIZE[1]}", "high", "medium")
    print(json.dumps(res)[:300])


def trim(im: Image.Image) -> Image.Image:
    box = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop(box)


def night(im: Image.Image) -> Image.Image:
    """Darkened and cooled, its alpha kept: the plaque under the night veil."""
    a = im.getchannel("A")
    rgb = ImageEnhance.Brightness(ImageEnhance.Color(im.convert("RGB")).enhance(0.6)).enhance(0.45)
    r, g, b = rgb.split()
    b = b.point(lambda v: min(255, int(v * 1.25 + 6)))
    out = Image.merge("RGB", (r, g, b)).convert("RGBA")
    out.putalpha(a)
    return out


def cut(c: int) -> None:
    src = Image.open(WORK / f"marks_c{c}.png").resize(SIZE, Image.LANCZOS)
    # the model answered with a clean alpha (the magenta asked for is not there): kept as is, else G8L-44's key
    if src.mode == "RGBA" and src.getchannel("A").getextrema()[0] == 0:
        keyed = src
    else:
        keyed = P.key(src.convert("RGB"))
    OUT.mkdir(parents=True, exist_ok=True)
    cw, ch = SIZE[0] // 3, SIZE[1] // 2
    boxes = {}
    for i, name in enumerate(NAMES):
        x, y = (i % 3) * cw, (i // 3) * ch
        piece = trim(keyed.crop((x, y, x + cw, y + ch)))
        if name == "pin":
            piece = piece.resize((round(piece.width * PIN_H / piece.height), PIN_H), Image.LANCZOS)
            piece.save(OUT / "pin.webp", "WEBP", quality=92, method=6)
        else:
            piece = piece.resize((PLAQUE_W, round(piece.height * PLAQUE_W / piece.width)), Image.LANCZOS)
            piece.save(OUT / f"plaque-{name}.day.webp", "WEBP", quality=92, method=6)
            night(piece).save(OUT / f"plaque-{name}.night.webp", "WEBP", quality=92, method=6)
        boxes[name] = piece.size
    print(json.dumps(boxes))


if __name__ == "__main__":
    {"paint": paint, "cut": cut}[sys.argv[1]](int(sys.argv[2]))
