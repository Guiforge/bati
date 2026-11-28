"""G8L-65 C: a hearth that grows, low and wide. The campfire's solid, grand and legendary (levels 3-4, 5-6, 7-9 in
state max) repainted by OpenAI gpt-image-2.6-sunburst on one sheet, wider and richer each rank, still low (G8L-59's
reason: nothing much taller than a villager and a half), leading to the lion brazier (mythic, kept).

    python3 -I fire65.py paint <c> [complexity]   # one call: the three stages side by side on magenta
    python3 -I fire65.py cut <c>                   # keyed, scaled to MAX_W, front corner on the stage anchor
    python3 -I fire65.py apply <c>                 # day written, night by relight.py, masks, provenance

Image 1: the three shipped stages, each the bottom 896 x 896 of its canvas, side by side; image 2 the rough (before),
image 3 the lion brazier (after). Cutting and applying reuse G8L-59's heart.py (key, defringe, holes, specks).
Candidates in ~/.cache/bati-art-loop/iso/g8l-65.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402  (this task's ledger; heart.py's own `import oai` then finds this one)

_spec = importlib.util.spec_from_file_location("heart", HERE.parent / "g8l-59" / "heart.py")
heart = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(heart)

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-65"
D = ROOT / "content/village/buildings/campfire"
STAGES = ["solid", "grand", "legendary"]
BOX = (0, 256, 896, 1152)
W, H = BOX[2] - BOX[0], BOX[3] - BOX[1]
# widest each may paint, dp of the 140 dp canvas: rough 59, lion brazier 106 with its earth
MAX_W = {"solid": 84, "grand": 96, "legendary": 106}

PROMPT = (
    "Image 1 shows the village fire of an isometric dark-fantasy village game at three ranks, each alone on flat "
    "magenta: left the third rank, middle the fourth, right the fifth. It is the heart of the village, where the "
    "heroes gather, and each rank is a trophy the player earned by training: it must make him proud. Image 2 is the "
    "rank before (a plain camp fire) and image 3 the top rank (a bronze fire bowl on lions), which both stay. Today "
    "the three read small and flat: repaint them so the fire is the proud heart of the square at every rank, each "
    "clearly WIDER and RICHER than the one before, filling its whole panel's width, building up to image 3. They stand "
    "in front of the great hall and must stay LOW: the stone and wood parts below a man's knee or waist, only the "
    "flames, torches and banner tops reaching about one and a half times a man's height, never higher. Make up for "
    "height with width, stone, carving, warm firelight and gold. Left (third rank): a ring of big dressed grey stones "
    "round a crackling fire, a black cauldron on a low iron trivet, three split-log benches round it, a stack of "
    "firewood, a hide drying on a low rack, a wide round of beaten earth and laid stones as its base. Middle (fourth "
    "rank): a wide round fire circle with a low kerb of dressed stone on a floor of fitted flagstones, a lively fire "
    "of logs with a whole roast on a long iron spit between two iron forks, two iron torches on short poles burning "
    "at the left and right of the circle, carved stone and wood benches with red cushions, a copper cauldron, "
    "firewood stacks, a flagstone ring with a clean stone kerb as its base. Right (fifth rank): a broad, low bronze "
    "fire bowl on a carved stone base of three steps, with a big warm fire, ringed by a low dressed-stone wall with "
    "carved seats and gilded caps, four short posts round it each carrying a small crimson and gold banner no higher "
    "than the flames, two lit iron braziers at the entrance, red and gold cushions, offerings of bread and wine, a "
    "wide square-and-round apron of pale dressed flagstones with a carved kerb as its base. Paint in the hand of "
    "images 2 and 3: hand painted and inked like a Belgian comic, nothing vector, nothing 3D-rendered, thin broken "
    "dark-brown ink lines, never a thick black outline, painted light from the upper left, muted earthy palette with "
    "warm firelight. Keep each centred exactly where it is in image 1, standing on the same ground spot with the same "
    "front corner, the same camera, angle and scale. No tripod, no crane, no gallows, no tall pole or mast. No text, "
    "no letters, no people. The background stays one flat untextured pure magenta (#FF00FF) everywhere around them, "
    "no halo, no shadow on the magenta.")
PROMPT2 = PROMPT.replace(
    "a black cauldron on a low iron trivet, three split-log benches round it",
    "a cauldron hung low on an iron hook beside it, two long log benches and a stone seat").replace(
    "a broad, low bronze fire bowl on a carved stone base of three steps",
    "a broad, low hammered copper and bronze fire basin held by four small carved stone feet on a round dais of two "
    "steps")


def sheet_in() -> list[pathlib.Path]:
    out = Image.new("RGBA", (W * 3, H), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        out.alpha_composite(heart.cell(D / f"{s}.jour.webp", BOX), (k * W, 0))
    dest = [WORK / "in_fire.png"]
    out.convert("RGB").save(dest[0])
    for r in ("rough", "mythic"):
        heart.cell(D / f"{r}.jour.webp", (0, 128, 896, 1152)).convert("RGB").save(WORK / f"ref_fire_{r}.png")
        dest.append(WORK / f"ref_fire_{r}.png")
    return dest


def paint(c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    res = oai.call(WORK / f"fire_c{c}.png", PROMPT2 if c % 2 else PROMPT, sheet_in(), f"{W * 3}x{H}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(c: int) -> None:
    src = Image.open(WORK / f"fire_c{c}.png").resize((W * 3, H), Image.LANCZOS)
    st = json.loads((D / "building.json").read_text())["stages"]
    solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
    log = {}
    for k, s in enumerate(STAGES):
        ship = Image.open(D / f"{s}.jour.webp")
        ax, ay = st[s]["anchor"]
        piece = heart.keyed(src.crop((k * W, 0, (k + 1) * W, H)))
        piece = heart.specks(piece)
        piece = piece.crop(solid(piece).getbbox())
        f = min(1.0, MAX_W[s] * ship.width / 140 / piece.width)
        piece = piece.resize((round(piece.width * f), round(piece.height * f)), Image.LANCZOS)
        canvas = Image.new("RGBA", ship.size, (0, 0, 0, 0))
        canvas.paste(piece, (round(ax - piece.width / 2), ay - piece.height + 1))
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = Image.composite(heart.P.despill(canvas.copy()), canvas, edge)
        canvas = heart.specks(heart.holes(heart.defringe(canvas)))
        canvas.save(WORK / f"fire_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        bb = solid(canvas).getbbox()
        log[s] = {"scale": round(f, 3), "bbox": bb, "h_dp": round((bb[3] - bb[1]) * 180 / ship.height),
                  "w_dp": round((bb[2] - bb[0]) * 140 / ship.width)}
    print(json.dumps(log))


def apply(c: int) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    prov = json.loads((D / "provenance.json").read_text())
    m = json.loads((D / "masks.json").read_text())
    for s in STAGES:
        d = D / f"{s}.jour.webp"
        Image.open(WORK / f"fire_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        relight.ecrire(d, D / f"{s}.nuit.webp", comme_avant=False)
        k = f"content/village/buildings/campfire/{s}"
        prov[f"{k}.jour.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-65/fire_c{c}.png (image 1: the shipped solid, grand and "
                            "legendary side by side on magenta, then the shipped rough and mythic)",
            "how": ("G8L-65: a hearth that grows, repainted wider and richer each rank and still low "
                    "(docs/architecture/engine/g8-look/tracks/g8l-65/fire65.py, PROMPT), keyed, scaled to at most "
                    "MAX_W, its front corner on the stage anchor, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-65: rebuilt from the new day."}
        m["masks"][s] = masque(Image.open(d).getchannel("A"))
    m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for f in D.glob("*.jour.webp"))
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, c, *rest = sys.argv[1:]
    {"paint": lambda: paint(int(c), *rest), "cut": lambda: cut(int(c)), "apply": lambda: apply(int(c))}[cmd]()
