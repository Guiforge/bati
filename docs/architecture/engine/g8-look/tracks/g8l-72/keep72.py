"""G8L-72: the keep repainted in the village's own hand (inked, brushed, worn stone), same silhouettes, its cloth blank
crimson with a gold border; then the crest's livery laid on that cloth by the game (clanMark forms per crown).

    python3 -I keep72.py guide             # image 1: G8L-68's three stages on magenta; image 2: gatehouse, forge, watchtower
    python3 -I keep72.py paint <c> [cx]    # one OpenAI call, candidate c
    python3 -I keep72.py cut <c>           # keyed, base centred as G8L-68 (keep68.cut)
    python3 -I keep72.py apply <c>         # day written, night by keep68.night, masks, provenance (points72.json)
    python3 -I keep72.py sheet             # candidates side by side with G8L-68's, for the eye
"""
import importlib.util, json, pathlib, sys
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE)]
import oai  # noqa: E402

_spec = importlib.util.spec_from_file_location("keep68", HERE.parent / "g8l-68" / "keep68.py")
k68 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(k68)
k68.oai = oai  # its paint is not used; keep its module from writing g8l-68's ledger

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-72"
k68.WORK = WORK
D = k68.D
STAGES, W, H = k68.STAGES, k68.W, k68.H
ORIG = WORK / "orig"  # G8L-68's files, kept before apply


def guide() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    ORIG.mkdir(exist_ok=True)
    sheet = Image.new("RGBA", (W * 3, H), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        src = ORIG / f"{s}.jour.webp"
        if not src.exists():
            for side in ("jour", "nuit"):
                Image.open(D / f"{s}.{side}.webp").save(ORIG / f"{s}.{side}.webp", lossless=True)
        sheet.alpha_composite(Image.open(src).convert("RGBA"), (k * W, 0))
    sheet.convert("RGB").save(WORK / "in_keep.png")
    # ref_hand.png: castle_wall, forge, watchtower mythic (day) cropped to their alpha, side by side on magenta


TAIL = (
    "The background stays one flat untextured pure magenta (#FF00FF) everywhere, no halo, no shadow on the magenta. "
    "No text, no letters, no people.")

HAND = (
    "Image 2 shows three buildings of the same village (a gatehouse, a forge, a watchtower): that is the hand to "
    "match exactly. Repaint image 1 as if the same artist painted it: drawn dark ink contour lines of varying weight, "
    "heavier on the outer silhouette and under overhangs, thin and broken on stone joints; visible brush strokes; "
    "dressed stone that is WORN and UNEVEN, blocks of irregular sizes, chipped edges and corners, some blocks darker or "
    "warmer than others, moss in the joints and on ledges, dark rain stains and streaks running down below the "
    "windows and the gallery, grime at the foot; warm ochre light on the left faces, cool blue-grey shade on the right "
    "faces, the same muted earthy palette as image 2. Never smooth, never airbrushed, never clean, never a 3D "
    "render: a hand-painted inked illustration, dark fantasy.")

KEEP = (
    "Image 1 shows the three stages of the KEEP of that village, each alone on flat magenta: left level 10, middle "
    "level 11, right level 12. Keep EVERYTHING of image 1's design exactly where it is: the same silhouettes, outlines, "
    "heights and widths, the same positions on the canvas, the same windows, doors, torches, gallery, crenellations, "
    "cones, orb, turret and beacon, the same flagstone forecourts. Only the painting changes. ")

CLOTH = (
    "Every banner and the great swallow-tailed standard become PLAIN cloth: a flat crimson field with a thin gold "
    "border, NOTHING painted on the field, no animal, no griffin, no device, no emblem, no pattern; keep their "
    "shapes, poles and folds. The left keep's small flag too. ")

PROMPTS = {
    0: KEEP + HAND + " " + CLOTH + TAIL,
    1: KEEP + HAND + " Push the wear: older, rougher stone, darker joints, more moss and soot, the ink lines bolder. "
       + CLOTH + TAIL,
}


def paint(c: int, complexity: str = "medium") -> None:
    guide()
    res = oai.call(WORK / f"keep_c{c}.png", PROMPTS[c], [WORK / "in_keep.png", WORK / "ref_hand.png"],
                   f"{W * 3}x{H}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(c: int) -> None:
    k68.cut(c)


def apply(c: int) -> None:
    """G8L-68's apply with this task's provenance; hand points (points68.json, still on their windows and fires after the
    repaint) and masks rewritten as G8L-68 did."""
    from integrate import ecrire_json  # noqa: F401 (keep68's sys.path)
    old = json.loads((D / "provenance.json").read_text())
    k68.apply(c)
    prov = json.loads((D / "provenance.json").read_text())
    for s in STAGES:
        k = f"content/village/buildings/keep/{s}"
        prov[f"{k}.jour.webp"] = {
            **old[f"{k}.jour.webp"],
            "derived_from": (f"~/.cache/bati-art-loop/iso/g8l-72/keep_c{c}.png (image 1: G8L-68's three stages on "
                             "magenta, image 2: castle_wall, forge and watchtower mythic day, cropped side by side)"),
            "how": ("G8L-72: G8L-68's keep repainted in the village's hand (inked contours, worn stone, stains), same "
                    "design, its banners and standard plain crimson with a gold border (docs/architecture/engine/"
                    f"g8-look/tracks/g8l-72/keep72.py, PROMPTS[{c}]), keyed, base centred on the footprint, WebP q90."),
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": (
            "G8L-72: its night from the new day (g8l-68/keep68.py night): relight's rallumer, then warm light from "
            "each lit window and fire hand point (g8l-68/points68.json); alpha identical.")}
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))


def sheet() -> None:
    """G8L-68's stages, then each candidate, one row each, on a mid grey."""
    rows = [[Image.open(ORIG / f"{s}.jour.webp") for s in STAGES]]
    for c in (0, 1):
        if (WORK / f"keep_c{c}_keep.webp").exists():
            rows.append([Image.open(WORK / f"keep_c{c}_{s}.webp") for s in STAGES])
    o = Image.new("RGBA", (W * 3, H * len(rows)), (70, 74, 70, 255))
    for j, row in enumerate(rows):
        for k, im in enumerate(row):
            o.alpha_composite(im.convert("RGBA"), (k * W, j * H))
    o.convert("RGB").save(WORK / "sheet.jpg", quality=88)


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"guide": lambda: guide(), "paint": lambda: paint(int(rest[0]), *rest[1:]), "cut": lambda: cut(int(rest[0])),
     "apply": lambda: apply(int(rest[0])),
     "sheet": sheet}[cmd]()
