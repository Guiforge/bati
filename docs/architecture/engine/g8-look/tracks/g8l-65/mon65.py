"""G8L-65 A: three monument steps worth three levels. The statue at the south gate (rankless `monument`, crowns at 10,
11, 12) repainted by OpenAI gpt-image-2.6-sunburst so each level is a finished picture, no worksite:
10 a dressed plinth with the hero's sword planted in it, braziers and banners; 11 the statue on it under a crimson
cloth tied with gilded ropes, garlands; 12 the hero unveiled (G8L-59's bronze), the cloth fallen at the foot,
laurels, gold leaf on the sword and circlet. The ritual's own painted scaffold (scaffold_s) shows the building work.

    python3 -I mon65.py paint <c> [complexity]   # one call: the three stages side by side on magenta
    python3 -I mon65.py cut <c>                  # keyed, each yard's centre laid on the shipped yard's (G8L-59's mon.py)
    python3 -I mon65.py apply <c>                # day written, night lit from its brazier hand points, masks, provenance

Image 1 is the three shipped stages (576 x 1024 each), image 2 the heroes hall's top rank for the hand. Cutting, night
and yard registration are G8L-59's mon.py, read from there.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "bld")]
import oai  # noqa: E402  (this task's ledger, found by mon.py's own import too)

sys.path.insert(1, str(HERE.parent / "g8l-59"))
_spec = importlib.util.spec_from_file_location("mon59", HERE.parent / "g8l-59" / "mon.py")
mon = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mon)
heart = mon.heart

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-65"
D = mon.D
STAGES = mon.STAGES
W, H = mon.W, mon.H

PROMPT = (
    "Image 1 shows the three stages of a statue monument that a hero raises by the gate of an isometric dark-fantasy "
    "village game, each alone on flat magenta: left level 10, middle level 11, right level 12. Each is the reward for "
    "a whole level of training: each must be a FINISHED, proud monument, never a building site. Repaint all three: no "
    "crane, no scaffold, no ladder, no wheelbarrow, no tools, no bucket, no loose blocks anywhere. Keep the hand of "
    "the right stage and of image 2: hand painted and inked like a Belgian comic, thin broken dark-brown ink lines, "
    "flat painted shading, nothing vector, nothing 3D-rendered, never glossy, light from the upper left, muted earthy "
    "palette. All three share the same base, the same size as in image 1: a compact square yard of pale dressed "
    "flagstones with a low kerb, two broad low steps, and a dressed square stone plinth with a carved moulding; two "
    "black iron braziers on tripods, BURNING with warm flames, close to the yard's left and right corners; two crimson "
    "banners with a gold device on short poles just behind them. Left, level 10, the promise: the finished plinth, "
    "clean and handsome, and planted point-down in its top, upright, the hero's great long sword with a gilded hilt, "
    "his round bronze shield and horned helm laid at the sword's foot as an offering, a wreath of oak leaves hung on "
    "the plinth's front, the braziers lit. Middle, level 11, the veiled statue: the same plinth with the statue "
    "standing on it, as tall as the right one, entirely covered by a great deep crimson cloth tied round with gilded "
    "ropes and tassels, the shape of the hero standing with both hands on a planted sword clearly readable under the "
    "cloth (head, shoulders, the sword's cross-guard), garlands of green leaves and red flowers hung between the two "
    "braziers and the plinth's corners, the braziers burning. Right, level 12, the unveiling: KEEP the hero of image "
    "1's right stage exactly as he is, the same weathered dark bronze with green verdigris and worn gold highlights, "
    "same face, pose, size and place, both hands resting on the pommel of the long sword planted before him; add a "
    "gilded laurel circlet on his head, gold leaf on the sword's blade and cross-guard, gilded edges on his cloak, the "
    "great crimson cloth fallen in heavy folds at the plinth's foot with its gilded ropes, laurel wreaths on the "
    "plinth, flowers and bread as offerings, the braziers burning high. The right stage must outshine the middle at a "
    "glance, the middle the left. Keep each stage centred where it is in image 1, its plinth on the same ground spot, "
    "the same camera, angle and scale, no taller than image 1's right stage. No text, no letters, no people. The "
    "background stays one flat untextured pure magenta (#FF00FF) everywhere, no halo, no shadow on the magenta.")
PROMPT2 = PROMPT.replace(
    "and planted point-down in its top, upright, the hero's great long sword with a gilded hilt, his round bronze "
    "shield and horned helm laid at the sword's foot as an offering",
    "and on its top, as an offering, the hero's round bronze shield set upright with his horned helm before it and "
    "his long sword with a gilded hilt laid across them").replace(
    "garlands of green leaves and red flowers hung", "garlands of green laurel and gold ribbons hung")


def paint(c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (W * 3, H), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        sheet.alpha_composite(Image.open(D / f"{s}.jour.webp").convert("RGBA"), (k * W, 0))
    sheet.convert("RGB").save(WORK / "in_monument.png")
    heart.cell(ROOT / "content/village/buildings/heroes_hall/mythic.jour.webp", (0, 0, 896, 1120)).convert("RGB").save(
        WORK / "ref_hall.png")
    res = oai.call(WORK / f"monument_c{c}.png", PROMPT2 if c % 2 else PROMPT,
                   [WORK / "in_monument.png", WORK / "ref_hall.png"], f"{W * 3}x{H}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(c: int) -> None:
    src = Image.open(WORK / f"monument_c{c}.png").resize((W * 3, H), Image.LANCZOS)
    solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
    log = {}
    for k, s in enumerate(STAGES):
        ship = Image.open(D / f"{s}.jour.webp")
        canvas = heart.specks(heart.keyed(src.crop((k * W, 0, (k + 1) * W, H))))
        # every stage registers on the unveiled stage's yard: the three share one base now
        (nx, ny), (ox, oy) = mon.yard_centre(solid(canvas)), mon.yard_centre(solid(Image.open(D / "monument.jour.webp")))
        dx, dy = round(ox - nx), round(oy - ny)
        canvas = ImageChops.offset(canvas, dx, dy)
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = heart.holes(heart.defringe(Image.composite(heart.P.despill(canvas.copy()), canvas, edge)))
        canvas.save(WORK / f"monument_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        bb = solid(canvas).getbbox()
        log[s] = {"shift": [dx, dy], "bbox": bb, "ship_bbox": solid(ship).getbbox()}
    print(json.dumps(log))


def apply(c: int) -> None:
    from integrate import ecrire_json, masque
    prov = json.loads((D / "provenance.json").read_text())
    m = json.loads((D / "masks.json").read_text())
    for s in STAGES:
        d = D / f"{s}.jour.webp"
        Image.open(WORK / f"monument_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        day = Image.open(d).convert("RGBA")
        mon.night(day, s).save(D / f"{s}.nuit.webp", "WEBP", quality=90, method=6)
        assert Image.open(D / f"{s}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
        k = f"content/village/buildings/monument/{s}"
        prov[f"{k}.jour.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-65/monument_c{c}.png (image 1: the three shipped stages "
                            "side by side on magenta, image 2: content/village/buildings/heroes_hall/mythic.jour.webp)",
            "how": ("G8L-65: three finished monument steps (10 the planted sword, 11 the veiled statue, 12 the hero "
                    "unveiled in gold leaf), no worksite (docs/architecture/engine/g8-look/tracks/g8l-65/mon65.py, "
                    "PROMPT), keyed, registered on the unveiled stage's yard, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": (
            "G8L-65: its night from the new day (G8L-59's mon.py night): relight's rallumer, then warm light from each "
            "brazier hand point, wide to the sides and longer upward; alpha identical.")}
        m["masks"][s] = masque(day.getchannel("A"))
    if "top" in m:
        m["top"] = min(Image.open(D / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                       for s in STAGES)
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, c, *rest = sys.argv[1:]
    {"paint": lambda: paint(int(c), *rest), "cut": lambda: cut(int(c)), "apply": lambda: apply(int(c))}[cmd]()
