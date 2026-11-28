"""G8L-67: the north-west quarter you can read. The tall high stages of the buildings round the observatory and the
champion arena (barn, farm, tent, windmill) repainted LOWER and wider by OpenAI (gpt-image-2.6-sunburst), richer
instead of taller, so the two landmarks keep the height. G8L-59's method (tracks/g8l-59/heart.py), whose helpers this
imports, with the whole 140 x 180 dp canvas shown and a height cap as well as a width cap.

    python3 -I nw.py paint <building> <c> [complexity]   # one call: the stages side by side on magenta
    python3 -I nw.py cut <building> <c>                   # keyed, scaled to MAX_W and MAX_H, front corner on the anchor
    python3 -I nw.py apply <building> <c> <stage>[,...]   # day written, night by relight.py, masks, provenance

Image 1 is the shipped stage(s) side by side, each its whole 896 x 1152 canvas. Image 2 is the shipped stage below,
which stays. Candidates live in ~/.cache/bati-art-loop/iso/g8l-67.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402  (imported first, so heart.py's own `import oai` gets this session's wrapper)

_spec = importlib.util.spec_from_file_location("heart59", HERE.parent / "g8l-59" / "heart.py")
H = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(H)
P = H.P

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-67"
B = ROOT / "content/village/buildings"
W, HT = 896, 1152

# building: (the stages repainted, the shipped stage shown as image 2)
PLAN = {
    "barn": (["legendary", "mythic"], "grand"),
    "farm": (["mythic"], "legendary"),
    "tent": (["mythic"], "legendary"),
    "windmill": (["mythic"], "legendary"),
}

# the widest and tallest a stage may paint, in dp (the canvas is 140 x 180); before: barn 139/164, farm 165, tent 168,
# windmill 167 tall. The observatory's mythic (164) and the arena's (149) keep the height.
MAX_W = {("barn", "legendary"): 128, ("barn", "mythic"): 134, ("farm", "mythic"): 132, ("tent", "mythic"): 134,
         ("windmill", "mythic"): 120}
MAX_H = {("barn", "legendary"): 112, ("barn", "mythic"): 120, ("farm", "mythic"): 116, ("tent", "mythic"): 128,
         ("windmill", "mythic"): 148}

COMMON = (
    "Image 1 shows {what} of an isometric dark-fantasy village game, alone on flat magenta. It stands in a crowded "
    "quarter of the village beside two landmarks that must stay the tallest there (an observatory tower with a copper "
    "dome, and a great pale stone arena), and it is drawn TOO TALL: its high parts cut across those landmarks and its "
    "neighbours. Repaint it {low}. Lower never means poorer: it is a trophy the player earned by training, so make up "
    "for the height with richer materials, carving, gold fittings, warm light and width; {grander} Keep its ground "
    "plot the same size and shape as in image 1, centred where it is, with the same front corner, the same camera, "
    "angle and scale. Paint in the hand of image 2: hand painted and inked like a Belgian comic, nothing vector, "
    "nothing 3D-rendered, thin broken dark-brown ink lines, never a thick black outline, painted light from the upper "
    "left, muted earthy palette. ")
LOW = ("LOW and WIDE: its highest point, finial and flag included, stays in the lower {frac} of its panel, the whole "
       "building at least as wide as it is tall, broad low-pitched roofs")
TAIL = (" No tower, mast, pole, beam, ladder or rod rising above the roofs. No text, no letters, no people. The "
        "background stays one flat untextured pure magenta (#FF00FF) everywhere around the building, no halo, no "
        "shadow on the magenta.")
BRIEF = {
    "barn": dict(
        what="the village barn at two ranks, left the lower rank, right the higher, each in its own panel",
        low=LOW.format(frac="three fifths"),
        grander="the right one must look clearly grander than the left one, and the left one clearly grander than "
                "image 2, which is the rank before and stays.",
        brief=(
            "Left: a long, wide timber-framed great barn on a dressed stone plinth, a broad low gabled roof of dark "
            "blue-grey slate with one low dormer, its long side facing us with wide double doors thrown open on golden "
            "hay, iron-bound beams, stacked hay bales, sacks and a loaded cart round its plot. Right, the top rank: the "
            "same barn made grand and wide, never taller: a long hall barn with a low lean-to wing at each end round a "
            "harvest yard, the broad low slate roof ridged with gilded caps, its dark beams banded with gold, gilded "
            "hinges and a golden wheat sheaf carved over the great doors, red and gold hangings beside them, warm "
            "lantern light from inside, a small golden weathercock on the ridge no taller than a man, an overflowing "
            "golden harvest of bales, sacks and a gilded cart round the yard.")),
    "farm": dict(
        what="the village farm at its top rank, alone in one panel",
        low=LOW.format(frac="three fifths"),
        grander="it must look clearly grander than image 2, which is the rank before and stays (keep its golden "
                "giant corn as the farm's mark, but laid down).",
        brief=(
            "A rich, low manor farm: a long two-storey farmhouse of warm dressed stone and dark timber under a broad "
            "low roof of golden straw thatch with a carved ridge, a granary on stone staddles beside it, a walled "
            "kitchen garden with neat green rows, beehives, pumpkins, a giant golden corn cob lying on its side in a "
            "carved wooden cradle as the farm's trophy, harvest ladders leaning against the granary no higher than its "
            "eaves, warm lit windows, a gilded weathervane with a golden cockerel on the chimney no taller than a man. "
            "No windmill, no standing giant corn stalk.")),
    "tent": dict(
        what="the training tent at its top rank, alone in one panel",
        low=LOW.format(frac="two thirds"),
        grander="it must look clearly grander than image 2, which is the rank before and stays.",
        brief=(
            "A grand war pavilion, wide and low: a long rectangular campaign tent of heavy crimson and cream striped "
            "canvas trimmed with gold braid, a lower side wing at each end, scalloped valances with gold fringe, carved "
            "wooden posts with brass finials, one short gilded centre pole with a small crimson and gold pennant only "
            "a little above the ridge, weapon racks, a banner chest and a lit iron brazier at the open entrance, guy "
            "ropes staked out wide on its plot. No mast, no rolled sails, no yard arms.")),
    "windmill": dict(
        what="the village windmill at its top rank, alone in one panel",
        low=("slimmer and a little lower: its highest point, sail tips included, stays in the lower four fifths of "
             "its panel"),
        grander="it must look clearly grander than image 2, which is the rank before and stays.",
        brief=(
            "A grand tower windmill: a slim round tower of pale dressed stone banded with blue-grey slate courses, a "
            "low gallery with a carved balustrade, a blue-grey slate cap ribbed with gold and a small gold finial, four "
            "great sails with gilded spars and cream canvas set in an X and spread wide, a low stone mill house with a "
            "slate roof at its foot, flour sacks and a cart. No lightning rods, no horns, no masts.")),
}
BRIEF2 = {  # the second candidate: another take, same rules
    "barn": {**BRIEF["barn"], "brief": BRIEF["barn"]["brief"].replace("dark blue-grey slate", "warm red clay tile")
             .replace("low slate roof", "low clay-tile roof")},
    "farm": {**BRIEF["farm"], "brief": BRIEF["farm"]["brief"].replace("a granary on stone staddles beside it",
                                                                    "a low stone granary with a dovecote gable")},
    "tent": {**BRIEF["tent"], "brief": BRIEF["tent"]["brief"].replace("crimson and cream striped", "deep blue and "
                                                                    "cream striped").replace("crimson and gold pennant",
                                                                                              "blue and gold pennant")},
    "windmill": {**BRIEF["windmill"], "brief": BRIEF["windmill"]["brief"].replace("pale dressed stone banded with "
                                                                                  "blue-grey slate courses",
                                                                                  "honey-coloured dressed stone")},
}


def prompt(b: str, c: int) -> str:
    d = (BRIEF2 if c % 2 else BRIEF)[b]
    return COMMON.format(**d) + d["brief"] + TAIL


def cell(path: pathlib.Path) -> Image.Image:
    out = Image.new("RGBA", (W, HT), (255, 0, 255, 255))
    out.alpha_composite(Image.open(path).convert("RGBA"))
    return out


def sheet_in(b: str) -> list[pathlib.Path]:
    stages, ref = PLAN[b]
    out = Image.new("RGBA", (W * len(stages), HT), (255, 0, 255, 255))
    for k, s in enumerate(stages):
        out.alpha_composite(cell(B / b / f"{s}.jour.webp"), (k * W, 0))
    dest = [WORK / f"in_{b}.png", WORK / f"ref_{b}_{ref}.png"]
    out.convert("RGB").save(dest[0])
    cell(B / b / f"{ref}.jour.webp").convert("RGB").save(dest[1])
    return dest


def paint(b: str, c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    n = len(PLAN[b][0])
    res = oai.call(WORK / f"{b}_c{c}.png", prompt(b, c), sheet_in(b), f"{W * n}x{HT}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(b: str, c: int) -> None:
    """Keyed, scaled down to MAX_W and MAX_H if over, the lowest opaque row on the stage anchor's row, centred on its
    column (G8L-59's placing)."""
    stages, _ = PLAN[b]
    src = Image.open(WORK / f"{b}_c{c}.png").resize((W * len(stages), HT), Image.LANCZOS)
    st = json.loads((B / b / "building.json").read_text())["stages"]
    log = {}
    solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
    for k, s in enumerate(stages):
        ship = Image.open(B / b / f"{s}.jour.webp")
        ax, ay = st[s]["anchor"]
        piece = H.keyed(src.crop((k * W, 0, (k + 1) * W, HT)))
        piece = piece.crop(solid(piece).getbbox())
        f = min(1.0, MAX_W[(b, s)] * ship.width / 140 / piece.width, MAX_H[(b, s)] * ship.height / 180 / piece.height)
        piece = piece.resize((round(piece.width * f), round(piece.height * f)), Image.LANCZOS)
        canvas = Image.new("RGBA", ship.size, (0, 0, 0, 0))
        canvas.paste(piece, (round(ax - piece.width / 2), ay - piece.height + 1))
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = Image.composite(P.despill(canvas.copy()), canvas, edge)
        canvas = H.specks(H.holes(H.defringe(canvas)))
        canvas.save(WORK / f"{b}_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        bb = solid(canvas).getbbox()
        log[s] = {"scale": round(f, 3), "bbox": bb, "h_dp": round((bb[3] - bb[1]) * 180 / ship.height),
                  "w_dp": round((bb[2] - bb[0]) * 140 / ship.width)}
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
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-67/{b}_c{c}.png (image 1: the shipped "
                            f"{' and '.join(PLAN[b][0])} on magenta, image 2 the shipped {PLAN[b][1]})",
            "how": ("G8L-67: repainted lower and wider so the observatory and the champion arena keep the height in "
                    "the north-west quarter, richer instead of taller (docs/architecture/engine/g8-look/tracks/g8l-67/"
                    "nw.py, prompt in COMMON + BRIEF + TAIL), keyed, scaled to at most MAX_W and MAX_H, its front "
                    "corner on the stage anchor, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-67: rebuilt from the new day."}
        m["masks"][s] = masque(Image.open(d).getchannel("A"))
    m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for f in d0.glob("*.jour.webp"))
    ecrire_json(d0 / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(d0 / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    if cmd == "paint":
        paint(rest[0], int(rest[1]), *rest[2:])
    elif cmd == "cut":
        cut(rest[0], int(rest[1]))
    elif cmd == "apply":
        apply(rest[0], int(rest[1]), rest[2].split(","))
    elif cmd == "prompt":
        print(prompt(rest[0], int(rest[1])))
