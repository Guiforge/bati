"""G8L-85 item 4: the top stage as a summit, not a gold tint. The farm's, the barn's and the fountain's mythic paintings
repainted as new, prouder buildings than their legendary (shape, material, craft; gold an accent), by OpenAI
(gpt-image-2.6-sunburst, oai.py, this task's ledger). G8L-67's method (tracks/g8l-67/nw.py), with G8L-59's key helpers:
image 1 the shipped mythic on magenta, image 2 the shipped legendary, which stays. Each cut is scaled to at most MAX_W x
MAX_H dp (the canvas is 140 x 180 dp) and its lowest opaque row laid on the stage anchor, centred on its column, so
the plot and the anchor stay. Night by relight.py after the hand points are moved (`points`).

    python3 -I top85.py paint <building> <c>
    python3 -I top85.py cut <building> <c>
    python3 -I top85.py apply <building> <c>
"""
import importlib.util, json, math, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE.parent / "g8l-75"), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402

oai.SESSION = "g8l-85"
oai.LEDGER = HERE / "ledger.jsonl"
oai.PROV = HERE / "provenance.json"
oai.CAP = 3.00
BUDGET = 2.00

_spec = importlib.util.spec_from_file_location("heart59", HERE.parent / "g8l-59" / "heart.py")
H = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(H)

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-85"
B = ROOT / "content/village/buildings"
# dp caps (legendary / old mythic, painted h x w): farm 137 / 87 x 123, barn 96 / 97 x 133, fountain 60 / 66 x 126
MAX_W = {"farm": 132, "barn": 134, "fountain": 128}
MAX_H = {"farm": 108, "barn": 112, "fountain": 100}

COMMON = (
    "Image 1 shows {what} of an isometric dark-fantasy village game at its TOP rank, alone on flat magenta. Image 2 is "
    "the same building one rank lower, which stays as it is. The top rank must read as a NEW and prouder building than "
    "image 2, never the same building tinted gold: show the step through shape, material and craft. A player must "
    "still recognise it as the same {name}. Keep its ground plot the same size and shape as in image 1, centred where "
    "it is, with the same front corner, the same camera, angle and scale. Keep it low and broad: {low}. Paint in the "
    "hand of image 2: hand painted and inked like a Belgian comic, nothing vector, nothing 3D-rendered, thin broken "
    "dark-brown ink lines, painted light from the upper left, muted earthy palette, natural stone, wood, slate and "
    "straw colours; gold only as small accents. Aucun animal ni emblème, tissu uni: no crest, no emblem, no heraldry, "
    "no animal, no bird, no weathercock, no figure, no statue, no carved sign or symbol anywhere, plain cloth only. ")
TAIL = (" No text, no letters, no people. The background stays one flat untextured pure magenta (#FF00FF) everywhere "
        "around the building, no halo, no shadow on the magenta.")
BRIEF = {
    "farm": dict(
        what="the village farm", name="farm",
        low="its highest point, chimneys included, stays in the lower three fifths of the panel",
        brief=(
            "A rich manor farm, wider and finer than image 2: a long farmhouse with a ground floor of dressed honey "
            "stone with cut stone window surrounds and a jettied upper storey of carved dark oak framing, a cross wing "
            "at one end under its own gable, deep crisp roofs of fresh combed straw thatch with a woven ridge, two tall "
            "stone chimneys, a low covered porch on carved oak posts; beside it a stone granary raised on staddle "
            "stones with a small copper-capped dovecote turret; a walled kitchen garden with neat green rows, straw "
            "beehive skeps and pumpkins; the farm's mark, a giant golden corn cob, lying in a carved oak cradle in the "
            "yard; warm lit windows; a plain iron arrow weathervane. No windmill, no standing corn stalk.")),
    "barn": dict(
        what="the village barn", name="barn",
        low="its highest point stays in the lower three fifths of the panel",
        brief=(
            "A great tithe barn: a long hall of dressed grey stone with stepped buttresses and cut quoins along its long "
            "side, tall carved oak doors with black iron strap hinges thrown open on golden hay, a steep roof of dark "
            "blue-grey slate with a small copper-capped louvre turret on the ridge and copper ridge rolls, a low "
            "lean-to wing at each end round a harvest yard, an outside stone stair up to a loft door, lanterns on iron "
            "brackets, a plain wooden hay wain, stacked bales and sacks. The gable over the doors is plain oak "
            "boarding with a small round loft hatch, nothing carved on it. No banners, no hangings.")),
    "fountain": dict(
        what="the village fountain", name="fountain",
        low="its highest point, the top jet included, stays in the lower half of the panel",
        brief=(
            "A grand civic fountain in the same pale cream stone with lime drips as image 2: a wide low basin of "
            "dressed stone with a moulded rim on a ring of shallow steps filling its plot, and from its centre a stout "
            "fluted stone column carrying two stacked round basins, each smaller and higher, water jetting from the top "
            "and spilling over every rim in clear curtains into the basin below, spray and foam where it lands, plain "
            "bronze pipe spouts round the lower rim, deep blue-green water with reflections, a paved border with a few "
            "low stone bollards. Height and presence come from the water and the stonework; carved mouldings only, "
            "gold only as thin bands. No statue, no figure, no animal, no head, no face, no mask at any spout.")),
}
STAGE = "mythic"
REF = "legendary"


def prompt(b: str) -> str:
    d = BRIEF[b]
    return COMMON.format(**d) + d["brief"] + TAIL


def size16(im: Image.Image) -> tuple[int, int]:
    return im.width, math.ceil(im.height / 16) * 16


def cell(path: pathlib.Path) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    out = Image.new("RGBA", size16(im), (255, 0, 255, 255))
    out.alpha_composite(im)
    return out


def paint(b: str, c: int) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    if oai.spent() > BUDGET - 0.15:
        sys.exit(f"budget: {oai.spent():.3f} $ spent of {BUDGET:.2f} $")
    ins = [WORK / f"top_in_{b}.png", WORK / f"top_ref_{b}.png"]
    cell(B / b / f"{STAGE}.jour.webp").convert("RGB").save(ins[0])
    cell(B / b / f"{REF}.jour.webp").convert("RGB").save(ins[1])
    w, h = size16(Image.open(B / b / f"{STAGE}.jour.webp"))
    res = oai.call(WORK / f"top_{b}_c{c}.png", prompt(b), ins, f"{w}x{h}", "high", "medium")
    print(json.dumps(res)[:300])


def cut(b: str, c: int) -> None:
    ship = Image.open(B / b / f"{STAGE}.jour.webp")
    if not (WORK / f"orig/{b}/{STAGE}.jour.webp").exists():
        (WORK / f"orig/{b}").mkdir(parents=True, exist_ok=True)
        for k in ("jour", "nuit"):
            Image.open(B / b / f"{STAGE}.{k}.webp").save(WORK / f"orig/{b}/{STAGE}.{k}.webp", lossless=True)
    w, h = size16(ship)
    src = Image.open(WORK / f"top_{b}_c{c}.png").resize((w, h), Image.LANCZOS).crop((0, 0, ship.width, ship.height))
    ax, ay = json.loads((B / b / "building.json").read_text())["stages"][STAGE]["anchor"]
    solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
    piece = H.keyed(src)
    piece = piece.crop(solid(piece).getbbox())
    f = min(1.0, MAX_W[b] * ship.width / 140 / piece.width, MAX_H[b] * ship.height / 180 / piece.height)
    piece = piece.resize((round(piece.width * f), round(piece.height * f)), Image.LANCZOS)
    canvas = Image.new("RGBA", ship.size, (0, 0, 0, 0))
    canvas.paste(piece, (round(ax - piece.width / 2), ay - piece.height + 1))
    a = canvas.getchannel("A")
    edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                               ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
    canvas = Image.composite(H.P.despill(canvas.copy()), canvas, edge)
    canvas = H.specks(H.holes(H.defringe(canvas)))
    canvas.save(WORK / f"top_{b}_c{c}_cut.webp", "WEBP", lossless=True)
    bb = solid(canvas).getbbox()
    print(json.dumps({"scale": round(f, 3), "bbox": bb, "h_dp": round((bb[3] - bb[1]) * 180 / ship.height),
                      "w_dp": round((bb[2] - bb[0]) * 140 / ship.width)}))


def apply(b: str, c: int) -> None:
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    d0 = B / b
    prov = json.loads((d0 / "provenance.json").read_text())
    m = json.loads((d0 / "masks.json").read_text())
    d = d0 / f"{STAGE}.jour.webp"
    Image.open(WORK / f"top_{b}_c{c}_cut.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
    relight.ecrire(d, d0 / f"{STAGE}.nuit.webp", comme_avant=False)
    k = f"content/village/buildings/{b}/{STAGE}"
    prov[f"{k}.jour.webp"] = {
        "derived_from": f"~/.cache/bati-art-loop/iso/g8l-85/top_{b}_c{c}.png (image 1: the shipped mythic on magenta, "
                        f"image 2 the shipped legendary)",
        "how": ("G8L-85: the top stage repainted as a new, prouder building than the legendary (shape, material and "
                "craft, gold an accent) instead of a gold tint (docs/architecture/engine/g8-look/tracks/g8l-85/top85.py, "
                "prompt in COMMON + BRIEF + TAIL), keyed, scaled to at most MAX_W and MAX_H, its front corner on the "
                "stage anchor, WebP q90."),
        "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
        "model": f"{oai.MODEL} (OpenAI Images API)",
    }
    prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-85: rebuilt from the new day."}
    m["masks"][STAGE] = masque(Image.open(d).getchannel("A"))
    m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for f in d0.glob("*.jour.webp"))
    ecrire_json(d0 / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(d0 / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, b, *rest = sys.argv[1:]
    {"paint": lambda: paint(b, int(rest[0])), "cut": lambda: cut(b, int(rest[0])),
     "apply": lambda: apply(b, int(rest[0])), "prompt": lambda: print(prompt(b))}[cmd]()
