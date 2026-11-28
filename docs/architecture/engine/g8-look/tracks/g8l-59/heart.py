"""G8L-59: a heart you can read. The tall stages of the small central buildings (well, campfire, fountain) repainted
LOW and wide by OpenAI (gpt-image-2.6-sunburst), richer instead of taller, each on its own painted base.

    python3 -I heart.py paint <building> <c> [complexity]   # one call: the two stages side by side on magenta
    python3 -I heart.py cut <building> <c>                   # keyed, scaled to MAX_W, front corner on the anchor
    python3 -I heart.py apply <building> <c> <stage>[,...]   # day written, night by relight.py, masks, provenance
    python3 -I heart.py glare                                # the lion brazier's day flame toned down (C)

Image 1 is the shipped pair of stages side by side, each cut to BOX of its 896-wide canvas. Images 2 (and 3) are the
shipped stages around them that stay: what comes before (and after). Each cut is
scaled down to its MAX_W and set as the shipped stages are: its front corner on the stage anchor's row, centred on its
column, so plot and anchor stay while the silhouette drops. Candidates live in ~/.cache/bati-art-loop/iso/g8l-59.
"""
import importlib.util, json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402

_spec = importlib.util.spec_from_file_location("paint44", HERE.parent / "g8l-44" / "paint.py")
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-59"
B = ROOT / "content/village/buildings"
BOX = (0, 288, 896, 1120)
W, H = BOX[2] - BOX[0], BOX[3] - BOX[1]

# building: (the two stages repainted, the shipped stages shown as images 2 and 3)
PLAN = {
    "well": (["legendary", "mythic"], ["grand"]),
    "campfire": (["grand", "legendary"], ["solid", "mythic"]),
    "fountain": (["legendary", "mythic"], ["grand"]),
}

COMMON = (
    "Image 1 shows the same small building of an isometric dark-fantasy village game at two ranks, left the lower "
    "rank, right the higher, each alone on flat magenta. It stands in the very middle of the village square, in front "
    "of the great hall, and it is drawn far TOO TALL: its tall parts cut across the buildings behind it. Repaint both "
    "LOW and WIDE: every part of each building stays below one third of the way down from the top of its panel, the "
    "whole thing wider than it is tall, its highest point no higher than one and a half times a man's height above "
    "its ground. Lower never means poorer: each is a trophy the player earned by training, so make up for the height "
    "with richer materials, carving, gold fittings, warm light and width. The right one must look clearly grander "
    "than the left one, and the left one clearly grander than image 2. Give each a clear painted base of its own: a "
    "ring or square of dressed flagstones with a low stone kerb, so it reads as one building with a clean edge. "
    "Paint in the hand of images 2 and 3: hand painted and inked like a Belgian comic, nothing vector, nothing "
    "3D-rendered, thin broken dark-brown ink lines, never a thick black outline, painted light from the upper left, "
    "muted earthy palette. Keep each building centred exactly where it is in image 1, standing on the same ground "
    "spot with the same front corner, the same camera, angle and scale. ")
TAIL = (" No crane, no gallows, no beam, pole, mast or tripod rising above the rest. No text, no letters, no people. "
        "The background stays one flat untextured pure magenta (#FF00FF) everywhere around the buildings, no halo, "
        "no shadow on the magenta.")
BRIEF = {
    "well": (
        "This is the village well; image 2 is its rank before, which stays. Left: a carved stone well-house: the round "
        "well kerb on a low stepped round dais, under a LOW open canopy of four short stout carved stone columns and a "
        "low four-sided slate roof whose eaves sit at a man's head height, a bronze windlass with gilded fittings under "
        "the roof, a lantern hung under each eave, a small iron-bound chest on the dais, a ring of flagstones with a "
        "kerb as its base. Right, the top rank: the same well-house made grand and wide: an octagonal terrace of pale "
        "dressed flagstones with a carved stone balustrade and three steps at the front, the well kerb carved with "
        "gilded runes, a low dome of pale carved stone on eight short columns with gilded ribs and a small gold finial, "
        "frost on the kerb's rim, the water in the well glowing a soft pale silver-blue, two crystal lanterns on short "
        "posts at the terrace corners, a small blue and gold banner on a short pole no taller than the dome."),
    "campfire": (
        "This is the village fire, where the heroes gather; image 2 is its rank before and image 3 its top rank (a "
        "bronze fire bowl on lions), which both stay. Keep both ranks below image 3 and the fire LOW. Left: a wide, low "
        "fire pit ringed with big dressed stones, a broad iron grill laid flat over the coals with a black cauldron "
        "sitting on it, low flames, two log benches, stacked firewood, a ring of flagstones with a kerb as its base. "
        "Right: a sunken round hearth of carved stone with a band of hammered copper round its rim, a low wrought-iron "
        "fire cradle full of glowing logs, low warm flames no taller than a man's knee, a copper cauldron hung LOW from "
        "a short iron hook beside it, a roast on a low iron spit, carved stone seats round it, a ring of fitted "
        "flagstones with a carved kerb as its base."),
    "fountain": (
        "This is the petrifying spring: its water turns what it touches to pale stone (limestone, travertine). Image 2 "
        "is its rank before, which stays. Left: the three round basins of image 2 joined into a wide low terrace of "
        "pale travertine pools stepping down, clear turquoise water spilling from pool to pool, the old pipe cut down "
        "to a short carved stone spout shaped like a lion's head, a small carved stone bench, crusts of pale stone on "
        "the rims, a square of flagstones with a kerb as its base. Right, the top rank: a grand and wide travertine "
        "cascade: five tiers of white and cream limestone terraces with turquoise pools, water running in thin bright "
        "veils from tier to tier, gilded spouts, a low carved kerb with gilded caps all round, a petrified stone wave "
        "curling only knee high at the back, small pale crystals growing on the upper rim, a flagstone apron with a "
        "kerb as its base."),
}
BRIEF2 = {  # the second candidate: another take, same rules
    "well": BRIEF["well"].replace("low four-sided slate roof", "low conical roof of carved stone shingles").replace(
        "a low dome of pale carved stone on eight short columns with gilded ribs and a small gold finial",
        "a low octagonal pavilion roof of dark slate with gilded ridge caps and a small gold finial, on eight short "
        "carved columns"),
    "campfire": BRIEF["campfire"].replace("a broad iron grill laid flat over the coals with a black cauldron sitting on it",
                                          "a black cauldron set low on three stones over the coals").replace(
        "a low wrought-iron fire cradle full of glowing logs", "a low round fire bowl of black iron on short feet"),
    "fountain": BRIEF["fountain"].replace("five tiers", "four wide tiers").replace(
        "a petrified stone wave curling only knee high at the back", "a low petrified stone shell at the back"),
}


def prompt(b: str, c: int) -> str:
    return COMMON + (BRIEF2 if c % 2 else BRIEF)[b] + TAIL


def cell(path: pathlib.Path, box=BOX) -> Image.Image:
    out = Image.new("RGBA", (box[2] - box[0], box[3] - box[1]), (255, 0, 255, 255))
    out.alpha_composite(Image.open(path).convert("RGBA").crop(box))
    return out


def sheet_in(b: str) -> list[pathlib.Path]:
    stages, refs = PLAN[b]
    out = Image.new("RGBA", (W * 2, H), (255, 0, 255, 255))
    for k, s in enumerate(stages):
        out.alpha_composite(cell(B / b / f"{s}.jour.webp"), (k * W, 0))
    dest = [WORK / f"in_{b}.png"]
    out.convert("RGB").save(dest[0])
    for r in refs:
        cell(B / b / f"{r}.jour.webp", (0, 96, 896, 1120)).convert("RGB").save(WORK / f"ref_{b}_{r}.png")
        dest.append(WORK / f"ref_{b}_{r}.png")
    return dest


def paint(b: str, c: int, complexity: str = "medium") -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    res = oai.call(WORK / f"{b}_c{c}.png", prompt(b, c), sheet_in(b), f"{W * 2}x{H}", "high", complexity)
    print(json.dumps(res)[:300])


def keyed(im: Image.Image) -> Image.Image:
    """Laid on magenta first (the model may answer transparent), then G8L-44's measured magenta key."""
    if im.mode == "RGBA":
        bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
        bg.alpha_composite(im)
        im = bg
    return P.key(im.convert("RGB"))


def best_shift(a: Image.Image, ref: Image.Image, r: int = 24) -> tuple[int, int]:
    """The integer shift (within r px) that lays alpha `a` best on `ref` (coarse, then refined), as in G8L-54."""
    def score(dx, dy, s):
        sh = ImageChops.offset(a, dx, dy)
        return sum(ImageChops.multiply(sh, ref).resize((ref.width // s, ref.height // s), Image.BOX).getdata())

    best = max(((dx, dy) for dx in range(-r, r + 1, 2) for dy in range(-r, r + 1, 2)), key=lambda d: score(*d, 4))
    return max(((best[0] + i, best[1] + j) for i in (-1, 0, 1) for j in (-1, 0, 1)), key=lambda d: score(*d, 2))


def defringe(im: Image.Image) -> Image.Image:
    """G8L-58: a not fully opaque pixel with a lilac cast (red and blue over green) takes the grey of its value."""
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, bl, a = px[x, y]
            if 0 < a < 250 and r > g + 6 and bl > g + 6:
                v = (r + g + bl) // 3
                px[x, y] = (v, v, v, a)
    return im


# the widest a stage may paint, in dp (140 dp is the whole canvas): the model answers as wide as its panel, and a 1 x 1
# campfire stage must stay narrower than its lion brazier (106 dp with its earth) and the 2 x 2 fountain inside its own
MAX_W = {("campfire", "grand"): 88, ("campfire", "legendary"): 100, ("fountain", "legendary"): 122,
         ("fountain", "mythic"): 126, ("well", "legendary"): 100, ("well", "mythic"): 128}


def holes(im: Image.Image) -> Image.Image:
    """The magenta seen through a gap inside the painting (between scaffold poles, behind a balustrade) that the
    border-connected key cannot reach: an opaque pixel whose red and blue both lead green by more than 50 is cut, and
    the ring of pixels round it softened. No accent here is that colour (the banners are crimson, blue or gold)."""
    px = im.load()
    cut = Image.new("L", im.size, 0)
    cp = cut.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, bl, a = px[x, y]
            if a > 0 and r - g > 50 and bl - g > 50:
                cp[x, y] = 255
    im.putalpha(ImageChops.subtract(im.getchannel("A"), cut.filter(ImageFilter.MaxFilter(3))))
    return im


def specks(im: Image.Image, keep: int = 40) -> Image.Image:
    """Drops the opaque islands smaller than `keep` cells of 4 x 4 px (a stray magenta-edge speck the key left), by
    flood-filling the alpha at a quarter size; everything joined to a bigger mass stays."""
    a = im.getchannel("A")
    small = a.resize((a.width // 4, a.height // 4), Image.BOX).point(lambda v: 255 if v > 8 else 0)
    lab = small.convert("L")
    px = lab.load()
    drop = Image.new("L", small.size, 0)
    for y in range(small.height):
        for x in range(small.width):
            if px[x, y] == 255:
                ImageDraw.floodfill(lab, (x, y), 100)
                part = lab.point(lambda v: 255 if v == 100 else 0)
                if sum(1 for v in part.getdata() if v) < keep:
                    drop.paste(255, mask=part)
                ImageDraw.floodfill(lab, (x, y), 1)
    gone = drop.resize(a.size, Image.NEAREST).filter(ImageFilter.MaxFilter(5))
    im.putalpha(ImageChops.subtract(a, gone))
    return im


def cut(b: str, c: int) -> None:
    """Keyed, scaled down to MAX_W if wider, and placed as the shipped stages are: the lowest opaque row (the base's
    front corner) on the stage anchor's row, the painting centred on the anchor's column."""
    stages, _ = PLAN[b]
    src = Image.open(WORK / f"{b}_c{c}.png").resize((W * 2, H), Image.LANCZOS)
    st = json.loads((B / b / "building.json").read_text())["stages"]
    log = {}
    for k, s in enumerate(stages):
        ship = Image.open(B / b / f"{s}.jour.webp")
        ax, ay = st[s]["anchor"]
        piece = keyed(src.crop((k * W, 0, (k + 1) * W, H)))
        solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
        piece = piece.crop(solid(piece).getbbox())
        f = min(1.0, MAX_W.get((b, s), 140) * ship.width / 140 / piece.width)
        piece = piece.resize((round(piece.width * f), round(piece.height * f)), Image.LANCZOS)
        canvas = Image.new("RGBA", ship.size, (0, 0, 0, 0))
        canvas.paste(piece, (round(ax - piece.width / 2), ay - piece.height + 1))
        a = canvas.getchannel("A")
        edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                                   ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
        canvas = Image.composite(P.despill(canvas.copy()), canvas, edge)
        canvas = specks(holes(defringe(canvas)))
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
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-59/{b}_c{c}.png (image 1: the shipped {' and '.join(PLAN[b][0])} "
                            f"side by side on magenta, then the shipped {' and '.join(PLAN[b][1])})",
            "how": ("G8L-59: repainted low and wide for a readable heart, richer instead of taller, on its own "
                    "flagstone base (docs/architecture/engine/g8-look/tracks/g8l-59/heart.py, prompt in COMMON + "
                    "BRIEF + TAIL), keyed, scaled to at most MAX_W, its front corner on the stage anchor, WebP q90."),
            "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
            "model": f"{oai.MODEL} (OpenAI Images API)",
        }
        prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-59: rebuilt from the new day."}
        m["masks"][s] = masque(Image.open(d).getchannel("A"))
    m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for f in d0.glob("*.jour.webp"))
    ecrire_json(d0 / "provenance.json", dict(sorted(prov.items())))
    ecrire_json(d0 / "masks.json", dict(sorted(m.items())))


GLARE_BOX = (290, 500, 610, 810)  # the lion brazier's flame on its canvas, clear of the banners and the log stack
GLARE = (0.84, 0.80, 0.70)  # what a fully bright flame pixel is multiplied by: dimmer, its white cores warmer


def glare(src: pathlib.Path, dest: pathlib.Path) -> int:
    """C: the lion brazier's day flame toned down, so the great hall behind carries the eye. A warm bright pixel
    (red over 190, green over 110, blue under 240, red over green) inside GLARE_BOX is pulled toward GLARE by its
    brightness; the night painting is not touched. Returns the pixels changed."""
    im = Image.open(src).convert("RGBA")
    px = im.load()
    n = 0
    x0, y0, x1, y1 = GLARE_BOX
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, bl, a = px[x, y]
            if a and r > 190 and g > 110 and bl < 240 and r >= g:
                t = min(1.0, (r + g - 300) / 180)
                px[x, y] = (round(r * (1 - t + t * GLARE[0])), round(g * (1 - t + t * GLARE[1])),
                            round(bl * (1 - t + t * GLARE[2])), a)
                n += 1
    im.save(dest, "WEBP", quality=90, method=6)
    return n


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    if cmd == "paint":
        paint(rest[0], int(rest[1]), *rest[2:])
    elif cmd == "cut":
        cut(rest[0], int(rest[1]))
    elif cmd == "glare":  # run once on the shipped day: it reads and writes the same file
        f = B / "campfire" / "mythic.jour.webp"
        print(glare(f, pathlib.Path(rest[0]) if rest else f))
    elif cmd == "apply":
        apply(rest[0], int(rest[1]), rest[2].split(","))
