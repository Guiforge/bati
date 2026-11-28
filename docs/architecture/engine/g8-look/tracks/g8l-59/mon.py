"""G8L-59: the statue at the gate (the rankless `monument`, levels 10 to 12) repainted by OpenAI in the buildings' inked
hand, lower and more compact, its yard kept off the rampart's end.

    python3 -I mon.py paint <c> [complexity]   # one call: fondation, chantier and monument side by side on magenta
    python3 -I mon.py cut <c>                  # keyed, each yard's centre laid on the shipped yard's
    python3 -I mon.py apply <c>                # day written, night lit from its braziers and lanterns, masks, provenance

Image 1 is the three shipped stages side by side on their 576 x 1024 canvases; image 2 is the heroes hall's top rank,
for the hand. The night is relight's family grade with the day's own lights kept, then warm light from each brazier or
lantern hand point the stage uses, falling off wide to the sides and longer upward.
"""
import json, math, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "bld")]
import oai  # noqa: E402
import heart  # noqa: E402

WORK = heart.WORK
D = ROOT / "content/village/buildings/monument"
STAGES = ["monument_fondation", "monument_chantier", "monument"]
W, H = 576, 1024

PROMPT = (
    "Image 1 shows the three stages of a statue monument that a hero raises at the gate of an isometric dark-fantasy "
    "village game, each alone on flat magenta: left, level 10, the worksite; middle, level 11, the statue under "
    "scaffolding; right, level 12, the statue unveiled. It is a building and a pride, the reward for a whole level, "
    "but it is drawn too tall and too smooth: repaint all three in the hand of image 2, hand painted and inked like a "
    "Belgian comic, thin broken dark-brown ink lines drawn on every edge and fold, flat painted shading, nothing "
    "vector, nothing 3D-rendered, never smooth or glossy, painted light from the upper left, muted earthy palette. "
    "The bronze is weathered: dark brown bronze with green verdigris in the folds and worn golden highlights on the "
    "edges, drawn and inked like the stone of image 2. Make it LOWER and more compact than image 1: the hero stands "
    "calm, broad and stocky, both hands resting on the pommel of a long sword planted point down before him, a round "
    "shield on his back, a cloak; no raised arm, no sword above his head. The figure is about one and a half times as "
    "tall as its plinth, and the whole monument, plinth and figure, is only a little taller than it is wide. The "
    "plinth is a dressed square stone block with a carved moulding, on two broad low steps, on a compact square yard "
    "of pale flagstones with a low kerb, a little SMALLER than image 1's paving; two black iron braziers on tripods "
    "stand close to the yard's left and right corners and two crimson banners with a gold device on short poles just "
    "behind them, close to the plinth, never out past the yard. Left, level 10, a handsome promise: the same yard "
    "paved, the dressed stone plinth already built on its steps, a sturdy timber crane beside it no taller than the "
    "finished statue would be, the bronze parts stacked on the paving under a tied canvas cloth, the crimson banners "
    "already up, two lanterns on posts at the yard's corners, tools and a few dressed blocks. Middle, level 11: the "
    "plinth finished, the bronze hero standing on it inside a timber scaffold with ladders, his lower half bare "
    "bronze, his chest and head still wrapped in canvas tied with ropes, the braziers lit. Right, level 12: the hero "
    "unveiled in weathered bronze, the braziers burning, offerings of flowers and bread at the plinth's foot. Keep "
    "each stage centred where it is in image 1, its plinth on the same ground spot, the same camera, angle and scale. "
    "No text, no letters, no people. The background stays one flat untextured pure magenta (#FF00FF) everywhere, no "
    "halo, no shadow on the magenta.")
PROMPT2 = PROMPT.replace("both hands resting on the pommel of a long sword planted point down before him",
                         "his left hand on the pommel of a sheathed sword at his hip, his right hand raised open at "
                         "shoulder height in greeting, the hand no higher than his head").replace(
    "a round shield on his back", "a round shield leaning against his leg")


def paint(c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (W * 3, H), (255, 0, 255, 255))
    for k, s in enumerate(STAGES):
        sheet.alpha_composite(Image.open(D / f"{s}.jour.webp").convert("RGBA"), (k * W, 0))
    sheet.convert("RGB").save(WORK / "in_monument.png")
    hall = heart.cell(ROOT / "content/village/buildings/heroes_hall/mythic.jour.webp", (0, 0, 896, 1120))
    hall.convert("RGB").save(WORK / "ref_hall.png")
    res = oai.call(WORK / f"monument_c{c}.png", PROMPT2 if c % 2 else PROMPT,
                   [WORK / "in_monument.png", WORK / "ref_hall.png"], f"{W * 3}x{H}", "high", complexity)
    print(json.dumps(res)[:300])


def yard_centre(a: Image.Image) -> tuple[float, float]:
    """The paved yard's centre, read as an iso square: its front corner is the lowest opaque row (x its middle), its
    half width the farthest any pixel of the bottom 200 rows reaches from that x (the braziers stand on the side
    corners), and the centre sits half that half width above the front corner. A smaller yard keeps its centre where
    the shipped one had it."""
    bottom = a.getbbox()[3] - 1
    row = a.crop((0, bottom, a.width, bottom + 1)).getbbox()
    cx = (row[0] + row[2]) / 2
    low = a.crop((0, bottom - 200, a.width, bottom + 1)).getbbox()
    half = max(cx - low[0], low[2] - cx)
    return cx, bottom - half / 2


def cut(c: int) -> None:
    src = Image.open(WORK / f"monument_c{c}.png").resize((W * 3, H), Image.LANCZOS)
    log = {}
    for k, s in enumerate(STAGES):
        ship = Image.open(D / f"{s}.jour.webp")
        canvas = heart.keyed(src.crop((k * W, 0, (k + 1) * W, H)))
        solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
        (nx, ny), (ox, oy) = yard_centre(solid(canvas)), yard_centre(solid(ship))
        dx, dy = round(ox - nx), round(oy - ny)
        canvas = ImageChops.offset(canvas, dx, dy)
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = heart.holes(heart.defringe(Image.composite(heart.P.despill(canvas.copy()), canvas, edge)))
        canvas.save(WORK / f"monument_c{c}_{s}.webp", "WEBP", quality=92, method=6)
        bb = solid(canvas).getbbox()
        log[s] = {"shift": [dx, dy], "bbox": bb}
    print(json.dumps(log))


def points(s: str) -> list[tuple[float, float]]:
    pts = json.loads((D / "hand.json").read_text())["points"]
    return [tuple(v) for n, v in pts.items() if n.endswith("_" + s) and ("brazier" in n or "lantern" in n)]


def night(day: Image.Image, s: str) -> Image.Image:
    import relight as R
    w, h = day.size
    out = R.rallumer(day).convert("RGB")
    src = points(s)
    small = Image.new("L", (w // 4, h // 4))

    def light(x: float, y: float) -> float:
        v = 0.0
        for fx, fy in src:
            dx, dy = x - fx, y - (fy - 20)
            sy = 150 if dy < 0 else 70  # up the figure longer than down to the paving
            v += 1.1 * math.exp(-0.5 * ((dx / 120) ** 2 + (dy / sy) ** 2))
        return v

    small.putdata([min(255, round(255 * light(4 * x + 2, 4 * y + 2))) for y in range(h // 4) for x in range(w // 4)])
    f = small.resize((w, h), Image.BILINEAR)
    lit = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", (w, h), R.LUEUR))
    out = ImageChops.add(out, ImageChops.multiply(lit, Image.merge("RGB", (f, f, f)))).convert("RGBA")
    out.putalpha(day.getchannel("A"))
    return out


def apply(c: int) -> None:
    from integrate import ecrire_json, masque
    prov = json.loads((D / "provenance.json").read_text())
    m = json.loads((D / "masks.json").read_text())
    for s in STAGES:
        d = D / f"{s}.jour.webp"
        Image.open(WORK / f"monument_c{c}_{s}.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
        day = Image.open(d).convert("RGBA")
        night(day, s).save(D / f"{s}.nuit.webp", "WEBP", quality=90, method=6)
        assert Image.open(D / f"{s}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
        k = f"content/village/buildings/monument/{s}"
        prov[f"{k}.jour.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-59/monument_c{c}.png (image 1: the three shipped stages "
                            "side by side on magenta, image 2: content/village/buildings/heroes_hall/mythic.jour.webp)",
            "how": ("G8L-59: repainted in the buildings' inked hand, weathered bronze, lower and more compact, its yard "
                    "kept off the rampart's end (docs/architecture/engine/g8-look/tracks/g8l-59/mon.py, PROMPT), keyed, "
                    "registered on the shipped stage, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": (
            "G8L-59: its night from the new day (mon.py night): relight's rallumer (family grade, the day's own lights "
            "kept), then warm light from each brazier or lantern hand point, wide to the sides and longer upward; "
            "alpha identical.")}
        m["masks"][s] = masque(day.getchannel("A"))
    if "top" in m:
        m["top"] = min(Image.open(D / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                       for s in STAGES)
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, c, *rest = sys.argv[1:]
    {"paint": lambda: paint(int(c), *rest), "cut": lambda: cut(int(c)), "apply": lambda: apply(int(c))}[cmd]()
