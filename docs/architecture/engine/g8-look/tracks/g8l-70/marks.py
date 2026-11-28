"""G8L-70: the marks that say "my training" at a glance, made once.

    python3 -I marks.py paint <c> <ref.jpg>   # one OpenAI call (gpt-image-2.6-sunburst): five medallion blanks, a laurel, a blank shield
    python3 -I marks.py cut <c>               # keyed, cut per cell, trimmed, written to assets/images/village/marks
    python3 -I marks.py icons                 # the six muscle glyphs, game-icons.net SVGs rasterised white on clear (ImageMagick)

The medallions and the shield carry no glyph: the muscle's icon is laid on them at draw time (tinted), so one blank per
material serves every muscle. Night files are not made: medallions and pins are drawn over the night veil as interface
marks, lit on their own. Candidates live in ~/.cache/bati-art-loop/iso/g8l-70.
"""
import importlib.util, json, pathlib, subprocess, sys
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE)]

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-70"
OUT = ROOT / "assets/images/village/marks"
SIZE = (1536, 1024)
# cells, row by row: four across, two down; the last cell is left empty
NAMES = ["medal-rough", "medal-solid", "medal-grand", "medal-legendary", "medal-mythic", "laurel", "shield"]
MEDAL_W = 128  # px wide (32 screen dp at 4x)
LAUREL_W = 168
SHIELD_H = 144  # as pin.webp
ICON = 128
GAME_ICONS = ROOT / "assets/game-icons.net.svg-foreground-white/icons/ffffff/transparent/1x1"
# the muscle's glyph: a body part where game-icons has one that reads at 14 px, a lift where it does not
MUSCLE_ICONS = {
    "arms": "delapouite/biceps",
    "chest": "delapouite/muscular-torso",
    "abs": "delapouite/abdominal-armor",
    "legs": "delapouite/leg",
    "shoulder": "delapouite/weight-lifting-up",
    "back": "delapouite/pull",
}

PROMPT = (
    "Image 1 is only a reference for the painting hand: ink line, colour, light from the upper left. Do not copy its "
    "content. Paint a new sprite sheet of seven small separate objects for the same hand-painted dark-fantasy village "
    "game, on one flat untextured pure magenta (#FF00FF) background, no shadow and no halo on the magenta. The objects "
    "sit in two rows of four cells, each centred in its own quarter of the row, with wide magenta space round each, "
    "none touching. The bottom row's last cell, on the right, stays empty magenta.\n"
    "The first five objects are the same round medal in five materials, all exactly the same size and silhouette, "
    "seen straight from the front: a thick coin with a raised rim, a thick dark brown-black inked outline round it, "
    "its centre a flat, smooth, slightly recessed field that is completely EMPTY (no symbol, no letter, no number, no "
    "face, no pattern). The field must stay a calm flat area, darker than the rim, so a small pale emblem laid on it "
    "later reads.\n"
    "Top row, first: rough dark weathered wood, a ring of bark, bound by a twist of rope.\n"
    "Top row, second: dark forged iron, four small rivets on the rim.\n"
    "Top row, third: warm bronze, a little green patina in the rim.\n"
    "Top row, fourth: bright silver, cool and clean.\n"
    "Bottom row, first: polished gold, a fine engraved border, the richest of the five, one small bright glint on the "
    "rim's upper left.\n"
    "Bottom row, second: an open wreath of gold laurel leaves, a circle open at the top, a little larger than a medal, "
    "drawn to frame one; its middle empty magenta.\n"
    "Bottom row, third: a small heraldic heater shield seen straight from the front, its face a deep dark iron, almost "
    "black and completely EMPTY (no emblem); a thin gold rim and a thick dark brown-black inked outline round it.\n"
    "Muted, desaturated colours as in image 1, soft painted shading, no glossy render, no 3D look. Simple and bold, "
    "readable when tiny."
)


def paint(c: int) -> None:
    import oai

    WORK.mkdir(parents=True, exist_ok=True)
    ref = WORK / "ref.png"
    im = Image.open(sys.argv[3]).convert("RGB")
    w, h = im.size
    im.crop((0, int(h * 0.18), w, int(h * 0.18) + w)).resize((1024, 1024), Image.LANCZOS).save(ref)
    res = oai.call(WORK / f"marks_c{c}.png", PROMPT, [ref], f"{SIZE[0]}x{SIZE[1]}", "high", "medium")
    print(json.dumps(res)[:300])


def trim(im: Image.Image) -> Image.Image:
    box = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop(box)


def cut(c: int) -> None:
    spec = importlib.util.spec_from_file_location("paint44", HERE.parent / "g8l-44" / "paint.py")
    P = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(P)
    src = Image.open(WORK / f"marks_c{c}.png").resize(SIZE, Image.LANCZOS)
    keyed = src if src.mode == "RGBA" and src.getchannel("A").getextrema()[0] == 0 else P.key(src.convert("RGB"))
    OUT.mkdir(parents=True, exist_ok=True)
    cw, ch = SIZE[0] // 4, SIZE[1] // 2
    boxes = {}
    for i, name in enumerate(NAMES):
        x, y = (i % 4) * cw, (i // 4) * ch
        piece = trim(keyed.crop((x, y, x + cw, y + ch)))
        if name == "shield":
            piece = piece.resize((round(piece.width * SHIELD_H / piece.height), SHIELD_H), Image.LANCZOS)
        else:
            w = LAUREL_W if name == "laurel" else MEDAL_W
            piece = piece.resize((w, round(piece.height * w / piece.width)), Image.LANCZOS)
        piece.save(OUT / f"{name}.webp", "WEBP", quality=92, method=6)
        boxes[name] = piece.size
    print(json.dumps(boxes))


def icons() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = WORK / "icons"
    tmp.mkdir(parents=True, exist_ok=True)
    for muscle, src in MUSCLE_ICONS.items():
        png = tmp / f"{muscle}.png"
        subprocess.run(["magick", "-background", "none", "-density", "384", str(GAME_ICONS / f"{src}.svg"),
                        "-resize", f"{ICON}x{ICON}", str(png)], check=True)
        Image.open(png).convert("RGBA").save(OUT / f"icon-{muscle}.webp", "WEBP", lossless=True)
    print(json.dumps(MUSCLE_ICONS))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "icons":
        icons()
    else:
        {"paint": paint, "cut": cut}[cmd](int(sys.argv[2]))
