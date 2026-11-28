"""G8L-54: the castle wall's gatehouse (grand, legendary, mythic) repainted by OpenAI in the hand of the new rampart.

    python3 -I gate.py paint <c> [complexity]   # one call: the three stages side by side on one magenta sheet
    python3 -I gate.py cut <c>                  # keyed, scaled back, each registered on its shipped stage
    python3 -I gate.py apply <c>                # day written, night by relight.py, masks, provenance

The three stages are cut to the box all three fit (x 112..896, y 144..1112 of the 896 x 1152 canvas), laid side by side
(2352 x 968), sent at 2304 x 960, and scaled back. Image 2 is the level 9 still with the G8L-54 rampart, for the hand.
Each cut is shifted by the integer offset that best lays it on its shipped stage's alpha: the plot, the anchor and the
door cells stay; the silhouette above may change. The canvas, anchors and hand points do not move.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402
from wall import WORK, best_shift, keyed, P  # noqa: E402

B = ROOT / "content/village/buildings/castle_wall"
STAGES = ["grand", "legendary", "mythic"]
BOX = (112, 144, 896, 1112)
W, H = BOX[2] - BOX[0], BOX[3] - BOX[1]
SEND = (2304, 960)
PROMPT = (
    "Image 1 shows the same castle gatehouse of an isometric dark-fantasy village game at three ranks, left to right, "
    "each alone on flat magenta: it is a trophy the player earns by training, and each rank must look clearly prouder "
    "than the one before. Image 2 shows the village it stands in, with its new rampart of weathered grey stone. Repaint "
    "the three in the hand of image 2 and of that rampart: hand painted and inked like a Belgian comic, nothing vector, "
    "nothing 3D-rendered, thin broken dark-brown ink lines, never a thick black outline, painted light from the upper "
    "left. Weathered grey stone with moss low down, like the rampart, never pale yellow. Keep every building exactly "
    "where it is in image 1, with the same ground plot, the same front corner, the same camera, angle and scale, and "
    "the same gate opening. Left, the lowest rank: a plain squat gate block with crenels and a timber walkway, sober "
    "and calmer than the others. Middle: the two round towers flanking the gate, with conical dark slate roofs and a "
    "raised iron portcullis. Right, the top rank, a great pride: the two tall towers with conical slate roofs topped by "
    "small bronze finials, a carved stone crest over the gate arch, warm torchlight in the gateway and the arrow "
    "slits, heavy iron-bound oak doors; no cyan, no blue light, no glow halo, no magic, no flag, no banner. At the foot "
    "of each, trodden earth and a soft contact shadow. The background stays one flat untextured pure magenta "
    "(#FF00FF) everywhere around the buildings.")


def sheet_in() -> pathlib.Path:
    out = Image.new("RGBA", (W * 3, H), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        out.alpha_composite(Image.open(B / f"{s}.jour.webp").convert("RGBA").crop(BOX), (k * W, 0))
    dest = WORK / "in_gate.png"
    out.convert("RGB").resize(SEND, Image.LANCZOS).save(dest)
    return dest


def paint(c: int, complexity: str = "medium") -> None:
    res = oai.call(WORK / f"gate_c{c}.png", PROMPT, [sheet_in(), WORK / "style_wall.png"],
                   f"{SEND[0]}x{SEND[1]}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(c: int) -> None:
    src = Image.open(WORK / f"gate_c{c}.png").resize((W * 3, H), Image.LANCZOS)
    log = {}
    for k, s in enumerate(STAGES):
        piece = keyed(src.crop((k * W, 0, (k + 1) * W, H)))
        canvas = Image.new("RGBA", (896, 1152), (0, 0, 0, 0))
        canvas.paste(piece, BOX[:2])
        ref = Image.open(B / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0)
        dx, dy = best_shift(canvas.getchannel("A").point(lambda v: 255 if v > 128 else 0), ref, 20)
        canvas = ImageChops.offset(canvas, dx, dy)
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = Image.composite(P.despill(canvas.copy()), canvas, edge)
        canvas.save(WORK / f"gate_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        log[s] = {"shift": [dx, dy]}
    print(json.dumps(log))


def apply(c: int) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    prov_path = B / "provenance.json"
    prov = json.loads(prov_path.read_text())
    m = json.loads((B / "masks.json").read_text())
    for s in STAGES:
        d = B / f"{s}.jour.webp"
        Image.open(WORK / f"gate_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        day = Image.open(d).convert("RGBA")
        relight.ecrire(d, B / f"{s}.nuit.webp", comme_avant=False)
        k = f"content/village/buildings/castle_wall/{s}"
        prov[f"{k}.jour.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-54/gate_c{c}.png (image 1: the shipped grand, legendary "
                            "and mythic side by side on magenta, image 2: the level 9 still with the G8L-54 rampart)",
            "how": ("G8L-54: the three top stages repainted on one sheet in the new rampart's hand "
                    "(docs/architecture/engine/g8-look/tracks/g8l-54/gate.py, prompt in PROMPT), keyed, scaled back, "
                    "registered on the shipped stage's alpha, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-54: rebuilt from the new day."}
        m["masks"][s] = masque(day.getchannel("A"))
    m["top"] = min(Image.open(B / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for s in ("rough", "solid", "grand", "legendary", "mythic"))
    ecrire_json(prov_path, dict(sorted(prov.items())))
    ecrire_json(B / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, c, *rest = sys.argv[1:]
    {"paint": lambda: paint(int(c), *rest), "cut": lambda: cut(int(c)), "apply": lambda: apply(int(c))}[cmd]()
