"""G8L-71: the heroes hall carries the player's animal, and no wolf is left on it.

    python3 -I hall71.py plain                # rough and solid: the gold wolf taken off the crimson shield, day and night
    python3 -I hall71.py glyphs               # the six crest glyphs in their field colours, one sheet (image 2 of paint)
    python3 -I hall71.py paint <c>            # one OpenAI call: six round shields, one per animal, 3 x 2 on magenta
    python3 -I hall71.py cut <c>              # each shield cut to its rim, written as elements/emblem_<animal>[_small]
    python3 -I hall71.py provenance <c>       # heroes_hall/provenance.json: the plain shields' note, the emblems' entries

The plain shield is a local edit, no model: the shield's field (an ellipse inside the rim) is painted again as its
crimson alone, each channel a plane fitted on the pixels that were crimson, on the day file and on the shipped night
file alike, so nothing else of either painting moves. The emblems are painted on one sheet (image 1: the plain rough shield,
4x; image 2: the glyph sheet) and cut to each of SIZES; their night is relight.py's from the day. Candidates in ~/.cache/bati-art-loop/iso/g8l-71.
"""
import json, pathlib, subprocess, sys
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "bld")]

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-71"
D = ROOT / "content/village/buildings/heroes_hall"
# the shield's field (inside the rim and its studs) as an ellipse: centre and radii, fitted by eye on the day files
SHIELDS = {"rough": ((225, 798), 32, 34), "solid": ((247, 831), 31, 29)}
# each emblem twice: over the rough's and solid's shield (its rim's diameter, px of the 896 canvas), and a small one for
# the grand's door roundel and the mythic's gable shield
SIZES = {"emblem_{}": 84, "emblem_{}_small": 32}
# the crest's field colours (constants/rawColors.ts animal*), and the boar's (its quarters vary: the crest's ink and bone)
FIELD = {"bear": "#8A672C", "ermine": "#5EDBFA", "salmon": "#FFAAAB", "stag": "#178485", "horse": "#599AE2",
         "boar": "#3B2F2A"}
ICON = {"bear": "delapouite/bear-head", "stag": "caro-asercion/deer-head", "horse": "delapouite/horse-head",
        "salmon": "various-artists/salmon", "boar": "lorc/boar-tusks", "ermine": "delapouite/ermine"}
ORDER = ["bear", "stag", "horse", "salmon", "ermine", "boar"]
WORDS = {
    "bear": "a bear's head in profile", "stag": "a stag's head seen from the front with branching antlers",
    "horse": "a horse's head in profile with its mane", "salmon": "a leaping salmon",
    "ermine": "the heraldic ermine spot (a dark three-tailed tuft under three dots), exactly as in image 2",
    "boar": "a boar's head seen from the front with curved tusks"}
PAINT = {
    "bear": "warm ochre brown", "stag": "deep teal green", "horse": "cornflower blue", "salmon": "soft salmon pink",
    "ermine": "pale icy sky blue", "boar": "very dark umber brown, the boar painted in bone white instead of ink"}


def is_field(p) -> bool:
    """The shield's crimson: what the field's colour and its light are read from (the wolf's gold and ink are not)."""
    r, g, b = p[:3]
    return r > 100 and g < 85 and b < 85 and r > 1.8 * g


def plain() -> None:
    for stage, ((cx, cy), rx, ry) in SHIELDS.items():
        day = Image.open(D / f"{stage}.jour.webp").convert("RGBA")
        for light in ("jour", "nuit"):
            f = D / f"{stage}.{light}.webp"
            im = Image.open(f).convert("RGBA")
            repaint(im, day, (cx, cy), rx, ry)
            im.save(f, "WEBP", quality=90, method=6)
        print(stage, "repainted")


def repaint(im: Image.Image, day: Image.Image, c, rx: int, ry: int) -> None:
    """The field painted again as its crimson alone: each channel a plane fitted (least squares) on the pixels the day
    file shows crimson, so the light across the shield stays, plus a faint grain; the edge feathered over 1.5 px."""
    import random
    rnd = random.Random(71)
    px, dp = im.load(), day.load()
    inside = [(x, y) for y in range(c[1] - ry, c[1] + ry + 1) for x in range(c[0] - rx, c[0] + rx + 1)
              if ((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2 <= 1]
    pts = [(x - c[0], y - c[1], px[x, y]) for x, y in inside if is_field(dp[x, y])]
    n = len(pts)
    sx, sy = sum(p[0] for p in pts), sum(p[1] for p in pts)
    sxx, syy, sxy = (sum(p[0] * p[0] for p in pts), sum(p[1] * p[1] for p in pts), sum(p[0] * p[1] for p in pts))

    def plane(ch: int):
        sv = sum(p[2][ch] for p in pts)
        sxv, syv = sum(p[0] * p[2][ch] for p in pts), sum(p[1] * p[2][ch] for p in pts)
        # normal equations of v = a + b x + c y, by Cramer
        m = [[n, sx, sy], [sx, sxx, sxy], [sy, sxy, syy]]
        det = lambda q: (q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0])
                         + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]))
        d = det(m)
        col = lambda k: [[(sv, sxv, syv)[i] if j == k else m[i][j] for j in range(3)] for i in range(3)]
        return [det(col(k)) / d for k in range(3)]

    planes = [plane(ch) for ch in range(3)]
    for x, y in inside:
        u, v = x - c[0], y - c[1]
        e = (u / rx) ** 2 + (v / ry) ** 2
        w = min(1.0, (1 - e ** 0.5) * max(rx, ry) / 1.5)
        grain = rnd.uniform(-3, 3)
        new = [max(0, min(255, a + b * u + cc * v + grain)) for a, b, cc in planes]
        old = px[x, y]
        px[x, y] = tuple(round(old[k] * (1 - w) + new[k] * w) for k in range(3)) + (old[3],)


def glyphs() -> pathlib.Path:
    WORK.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGB", (1536, 1024), (255, 0, 255))
    from PIL import ImageDraw
    for i, a in enumerate(ORDER):
        x0, y0 = (i % 3) * 512, (i // 3) * 512
        ImageDraw.Draw(sheet).ellipse((x0 + 56, y0 + 56, x0 + 456, y0 + 456), fill=FIELD[a])
        svg = ROOT / f"assets/game-icons.net.svg-foreground-white/icons/ffffff/transparent/1x1/{ICON[a]}.svg"
        png = WORK / f"glyph_{a}.png"
        subprocess.run(["magick", "-background", "none", str(svg), "-resize", "260x260", str(png)], check=True)
        g = Image.open(png).convert("RGBA")
        ink = (236, 226, 204) if a == "boar" else (28, 22, 18)
        tinted = Image.new("RGBA", g.size, ink + (0,))
        tinted.putalpha(g.getchannel("A"))
        sheet.paste(tinted, (x0 + 126, y0 + 126), tinted)
    out = WORK / "glyphs.png"
    sheet.save(out)
    return out


def prompt() -> str:
    cells = "; ".join(f"{['top left', 'top middle', 'top right', 'bottom left', 'bottom middle', 'bottom right'][i]}: "
                      f"{WORDS[a]}, the field {PAINT[a]}" for i, a in enumerate(ORDER))
    return (
        "Image 1 is a round wooden shield from an isometric dark-fantasy village game, hand painted and inked like a "
        "Belgian comic: a crimson field inside a weathered wooden rim with iron studs, seen slightly from the left. "
        "Image 2 is a layout of six heraldic devices, each an animal silhouette on a coloured disc. Paint six copies of "
        "the shield of image 1, in a 3 by 2 grid exactly where the discs of image 2 are, each the same size, same "
        "angle, same wooden rim and studs, same light from the upper left, but with its field painted in the colour of "
        "its disc and the device of its disc painted large on it, the same silhouette as image 2, filling most of the field, in dark ink-brown, as a "
        "bold simple heraldic charge readable from far away: " + cells + ". Painted by hand like image 1, a little "
        "weathered, thin broken dark-brown ink lines, never vector, never 3D, never glossy; the colours muted and "
        "earthy enough to sit on a timber hall. No text, no letters, nothing else. The background stays one flat "
        "untextured pure magenta (#FF00FF) everywhere around the shields, no shadow on the magenta.")


def paint(c: int) -> None:
    import oai
    WORK.mkdir(parents=True, exist_ok=True)
    (cx, cy), _, _ = SHIELDS["rough"]
    ref = Image.new("RGBA", (128, 128), (255, 0, 255, 255))
    ref.alpha_composite(Image.open(D / "rough.jour.webp").convert("RGBA").crop((cx - 64, cy - 64, cx + 64, cy + 64)))
    ref = ref.resize((512, 512), Image.LANCZOS)
    ref.convert("RGB").save(WORK / "ref_shield.png")
    res = oai.call(WORK / f"emblems_c{c}.png", prompt(), [WORK / "ref_shield.png", glyphs()], "1536x1024", "high")
    print(json.dumps(res)[:300])


def disc_of(cell: Image.Image) -> tuple[float, float, float, float]:
    """The painted shield's outer rim as an ellipse (cx, cy, rx, ry): the bounds of the rim's pale beige pixels, the
    outermost paint of each shield. The model left a soft brown shadow on the magenta, so no colour key: its pixels
    is darker (green under 150) than the rim's pale wood."""
    px = cell.load()
    pts = [(x, y) for y in range(0, cell.height, 2) for x in range(0, cell.width, 2)
           if (lambda r, g, b: g > 150 and r > 170 and b - g <= 8 and abs(r - g) < 45)(*px[x, y][:3])]

    def span(vs: list[int]) -> tuple[int, int]:
        # the contiguous run (gaps under 6 px) that holds the median: stray pale pixels of the shadow stay out
        vs = sorted(set(vs))
        mid = vs[len(vs) // 2]
        lo = hi = vs.index(mid)
        while lo > 0 and vs[lo] - vs[lo - 1] < 6:
            lo -= 1
        while hi < len(vs) - 1 and vs[hi + 1] - vs[hi] < 6:
            hi += 1
        return vs[lo], vs[hi]

    (x0, x1), (y0, y1) = span([p[0] for p in pts]), span([p[1] for p in pts])
    return (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2


def cut(c: int) -> None:
    import relight
    from PIL import ImageDraw, ImageFilter
    src = Image.open(WORK / f"emblems_c{c}.png").convert("RGB").resize((1536, 1024), Image.LANCZOS)
    (D / "elements").mkdir(exist_ok=True)
    for i, a in enumerate(ORDER):
        x0, y0 = (i % 3) * 512, (i // 3) * 512
        cell = src.crop((x0, y0, x0 + 512, y0 + 512))
        cx, cy, rx, ry = disc_of(cell)
        r = max(rx, ry) + 3  # a square crop: the pale wood's bounds, plus the rim's dark ink outline
        piece = cell.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).convert("RGBA")
        m = Image.new("L", piece.size, 0)
        ImageDraw.Draw(m).ellipse((1, 1, piece.width - 2, piece.height - 2), fill=255)
        piece.putalpha(m.filter(ImageFilter.GaussianBlur(1.2)))
        for name, size in SIZES.items():
            day = D / f"elements/{name.format(a)}.jour.webp"
            piece.resize((size, size), Image.LANCZOS).save(day, "WEBP", quality=92, method=6)
            relight.ecrire(day, D / f"elements/{name.format(a)}.nuit.webp", comme_avant=False)
        print(a, [round(v) for v in (cx, cy, rx, ry)])


def provenance(c: int) -> None:
    """The plain shields' note on the rough and solid entries, and one entry per emblem file."""
    import relight
    from integrate import ecrire_json
    import oai
    f = D / "provenance.json"
    prov = json.loads(f.read_text())
    k = "content/village/buildings/heroes_hall"
    note = (" G8L-71: the wolf taken off the shield, its field painted again as its crimson alone (a plane fitted per "
            "channel on the crimson pixels, docs/architecture/engine/g8-look/tracks/g8l-71/hall71.py plain).")
    for stage in SHIELDS:
        for light in ("jour", "nuit"):
            e = prov[f"{k}/{stage}.{light}.webp"]
            if "G8L-71" not in e["how"]:
                e["how"] += note
    for a in ORDER:
        for name in SIZES:
            day = {
                "derived_from": f"~/.cache/bati-art-loop/iso/g8l-71/emblems_c{c}.png (image 1: the plain rough shield, "
                                "4x; image 2: the six crest glyphs of hooks/useGameIcon.ts on their field colours)",
                "how": ("G8L-71: the hero's crest animal on the heroes hall's shield, six painted on one sheet "
                        "(docs/architecture/engine/g8-look/tracks/g8l-71/hall71.py, prompt()), cut to the rim's disc, "
                        f"{SIZES[name]} px, WebP q92."),
                "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
                "model": f"{oai.MODEL} (OpenAI Images API)",
            }
            prov[f"{k}/elements/{name.format(a)}.jour.webp"] = day
            prov[f"{k}/elements/{name.format(a)}.nuit.webp"] = {**day, "how": relight.RELIT + " G8L-71: from the day."}
    ecrire_json(f, prov)


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"plain": plain, "glyphs": lambda: print(glyphs()), "paint": lambda: paint(int(rest[0])),
     "cut": lambda: cut(int(rest[0])), "provenance": lambda: provenance(int(rest[0]))}[cmd]()
