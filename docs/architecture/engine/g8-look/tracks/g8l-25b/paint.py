"""G8L-25b: new villagers at work, painted by Klein from a flat mock-up in the pose the rig needs, in the hand of the
shipped smith and sage. One edit per figure from the mock-up (never an edit of an edit).

    python3 -I paint.py mock                      # <cache>/mock_<role>.png, the flat mock-ups, for reading
    python3 -I paint.py paint <attempt> [role ...] # 3 candidates per role, through iso_loop's guard, probe g8l_25b
    python3 -I paint.py sheet <attempt>           # <cache>/sheet_a<attempt>.png, every candidate on magenta
    python3 -I paint.py pick <attempt> <role>=<c> ...  # keyed onto the 768 sprite canvas, work/<role>.webp

Image 1 (768 x 576, under Klein's 768 x 768 tier) holds two figures on flat green: on the left the shipped smith, on the
right the mock-up, each its CROP scaled K. Image 2 is the shipped sage on green, a second reference for the hand. The
mock-up stands on the sprite canvas's feet line (384, 728), as tall as the smith, facing right (its work is on its right),
its tool held out clear of the body so the rig can cut it into parts.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_25b"
CACHE = I.L.WORK / "g8l-25b"
PIECES = ROOT / "assets/images/village/iso/pieces"
HERE = pathlib.Path(__file__).resolve().parent
PICKS = json.loads((HERE / "work" / "picks.json").read_text()) if (HERE / "work" / "picks.json").exists() else {}
CROP = (240, 430, 540, 740)
K = 1.25
SIZE = (768, 576)
GREEN = (0, 180, 0)

SKIN, HAIR = (196, 150, 120), (70, 50, 40)
WOOL, LINEN, LEATHER, DARK = (120, 90, 70), (170, 150, 120), (100, 70, 45), (60, 55, 60)
WOOD, IRON = (130, 95, 60), (90, 90, 95)


def person(d: ImageDraw.ImageDraw, x: int, top: int, shirt, skirt=None, lean: int = 0, hair=HAIR) -> None:
    """A villager seen three-quarter, facing right: head, torso, legs (or a skirt), feet on y 728. `lean` shifts the
    shoulders right of the hips, px."""
    feet = 728
    hip = top + 140
    d.polygon([(x - 26 + lean, top + 50), (x + 26 + lean, top + 50), (x + 22, hip), (x - 22, hip)], fill=shirt)
    if skirt:
        d.polygon([(x - 24, hip - 4), (x + 24, hip - 4), (x + 34, feet - 8), (x - 32, feet - 8)], fill=skirt)
    else:
        d.polygon([(x - 22, hip), (x - 2, hip), (x - 6, feet - 8), (x - 24, feet - 8)], fill=DARK)
        d.polygon([(x + 2, hip), (x + 22, hip), (x + 26, feet - 8), (x + 8, feet - 8)], fill=DARK)
    d.ellipse((x - 30, feet - 12, x - 2, feet), fill=LEATHER)
    d.ellipse((x + 4, feet - 12, x + 36, feet), fill=LEATHER)
    d.rectangle((x - 24, hip - 8, x + 24, hip), fill=LEATHER)  # belt
    d.ellipse((x - 19 + lean, top, x + 21 + lean, top + 46), fill=SKIN)
    d.pieslice((x - 20 + lean, top - 2, x + 22 + lean, top + 40), 180, 360, fill=hair)


def arm(d, a, b, c, fill, w: int = 13) -> None:
    """An arm from shoulder a to elbow b to hand c, the hand a skin disc."""
    d.line([a, b, c], fill=fill, width=w, joint="curve")
    d.ellipse((c[0] - 8, c[1] - 8, c[0] + 8, c[1] + 8), fill=SKIN)


def mock(role: str) -> Image.Image:
    im = Image.new("RGB", (768, 768), GREEN)
    d = ImageDraw.Draw(im)
    x, top = 370, 458
    if role == "well":
        # a woman holding a wooden bucket by its rope handle in both hands, out in front of her
        person(d, x, top, (110, 95, 80), skirt=(85, 70, 60), lean=4, hair=(150, 140, 120))
        arm(d, (x + 20, top + 62), (x + 44, top + 100), (x + 70, top + 112), (110, 95, 80))
        d.line([(x + 70, top + 112), (x + 70, top + 128)], fill=(80, 60, 40), width=3)
        d.polygon([(x + 50, top + 128), (x + 92, top + 128), (x + 86, top + 172), (x + 56, top + 172)], fill=WOOD)
    elif role == "cook":
        # a stout woman with a long wooden paddle held in both hands, its blade down in front of her, to her right
        person(d, x, top, (140, 120, 95), skirt=(100, 60, 50), lean=6, hair=(90, 60, 40))
        d.rectangle((x - 20, top + 60, x + 20, top + 150), fill=(190, 180, 160))  # apron
        d.line([(x + 40, top + 50), (x + 112, top + 196)], fill=WOOD, width=7)
        d.polygon([(x + 104, top + 186), (x + 122, top + 180), (x + 128, top + 216), (x + 112, top + 220)], fill=WOOD)
        arm(d, (x + 22, top + 62), (x + 40, top + 88), (x + 56, top + 82), (140, 120, 95))
        arm(d, (x + 18, top + 70), (x + 52, top + 108), (x + 74, top + 124), (140, 120, 95))
    elif role == "poker":
        # a big man with a long iron poker held in both hands, angled down to the ground at his right
        person(d, x, top, (120, 70, 50), lean=8)
        d.line([(x + 30, top + 72), (x + 140, top + 230)], fill=IRON, width=6)
        d.line([(x + 140, top + 230), (x + 150, top + 222)], fill=IRON, width=6)
        arm(d, (x + 24, top + 62), (x + 46, top + 92), (x + 50, top + 100), (120, 70, 50))
        arm(d, (x + 20, top + 70), (x + 56, top + 112), (x + 86, top + 150), (120, 70, 50))
    elif role == "wrestlers":
        # two men in short tunics grappling, each with his hands on the other's shoulders, leaning in, heads together
        person(d, x - 46, top + 6, (150, 120, 90), lean=22)
        im2 = Image.new("RGB", (768, 768), GREEN)
        person(ImageDraw.Draw(im2), 768 - (x + 46), top + 6, (110, 80, 70), lean=22, hair=(40, 30, 25))
        im2 = im2.transpose(Image.FLIP_LEFT_RIGHT)
        key = ImageChops.difference(im2, Image.new("RGB", im2.size, GREEN)).convert("L").point(lambda v: 255 if v else 0)
        im.paste(im2, (0, 0), key)
        d = ImageDraw.Draw(im)
        arm(d, (x - 24, top + 62), (x + 2, top + 72), (x + 20, top + 64), (150, 120, 90))
        arm(d, (x + 24, top + 62), (x - 2, top + 76), (x - 20, top + 66), (110, 80, 70))
    elif role == "mower":
        # a man with a scythe: the long shaft held in both hands across his front, the curved blade low at his right
        person(d, x, top, (120, 110, 80), lean=6)
        d.line([(x + 6, top + 60), (x + 100, top + 236)], fill=WOOD, width=6)
        d.polygon([(x + 96, top + 232), (x + 160, top + 246), (x + 164, top + 238), (x + 104, top + 222)], fill=IRON)
        arm(d, (x + 22, top + 62), (x + 40, top + 90), (x + 36, top + 80), (120, 110, 80))
        arm(d, (x + 18, top + 70), (x + 54, top + 112), (x + 78, top + 168), (120, 110, 80))
    elif role == "soldier":
        # pass 2: a soldier with a broad wooden practice sword raised before him in both hands; at his right, clear of
        # him, a small straw practice dummy on a stake (rigged apart: it rocks when struck)
        person(d, x - 20, top, (120, 40, 35), lean=4, hair=(110, 110, 115))
        d.polygon([(x + 2, top + 44), (x + 46, top - 2), (x + 60, top + 8), (x + 18, top + 56)], fill=WOOD)
        arm(d, (x - 2, top + 62), (x + 14, top + 82), (x + 10, top + 40), (120, 40, 35))
        arm(d, (x - 6, top + 70), (x + 22, top + 92), (x + 16, top + 34), (120, 40, 35))
        d.line([(x + 125, top + 120), (x + 125, top + 268)], fill=WOOD, width=8)
        d.ellipse((x + 100, top + 100, x + 150, top + 190), fill=(190, 160, 90))
        d.ellipse((x + 110, top + 72, x + 140, top + 104), fill=(190, 160, 90))
    return im


LOOK = {
    "well": ("a village woman with a grey linen headscarf, a dull brown wool dress and a darker apron, holding a small "
             "wooden bucket with iron hoops by its rope handle, both arms reaching forward"),
    "cook": ("a stout village cook with a red-brown wool dress, a pale stained apron, sleeves rolled up, both hands on "
             "a long wooden paddle whose flat blade points down and forward"),
    "poker": ("a broad bearded man in a rust-brown leather jerkin and dark trousers, both hands on a long black iron "
              "poker that slants down and forward to the ground"),
    "wrestlers": ("two bare-armed young men in short belted tunics, one ochre and one dark brown, grappling: each grips "
                  "the other's shoulders, heads close, leaning into each other, feet planted wide"),
    "soldier": ("a stocky soldier in a steel helmet, a mail shirt under a dark red tabard and brown boots, both hands "
                "on the grip of a broad, thick wooden practice sword raised before him, its wide blade pointing up and "
                "forward; at his right, clear of him, a small straw practice dummy tied on a wooden stake, a straw "
                "head and a straw body bound with rope"),
    "mower": ("a lean farmer in a faded olive tunic and a straw hat, both hands on the long wooden shaft of a scythe "
              "held across his front, the long curved iron blade low and to his right, near the ground"),
}
PROMPT = ("Image 1 shows two small standing figures on a flat green background. The left figure is a hand-painted "
          "villager, inked like a Belgian comic, lit from the upper left, with a face, shaded cloth, worn leather and "
          "small details. Image 2 is another villager painted in the same hand. The right figure of image 1 is a rough "
          "flat mock-up: paint it as {look}, in exactly the left figure's style and finish, with faces and hands. "
          "Muted dark-fantasy colours, the same ink line and shading as the left figure, the same light from the upper "
          "left. The right figure keeps its pose, its height, its place and the spot it stands on, three-quarter view "
          "turned to the right. The tool is held clear of the body, nothing hides it. Keep the left figure as it is. "
          "Flat green background, no ground, no shadow.")


def on_green(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA").crop(CROP)
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    w, h = im.size
    return bg.convert("RGB").resize((round(w * K), round(h * K)), Image.LANCZOS)


def slot(right: bool) -> tuple[int, int]:
    w, h = round((CROP[2] - CROP[0]) * K), round((CROP[3] - CROP[1]) * K)
    return ((SIZE[0] // 2 if right else 0) + (SIZE[0] // 2 - w) // 2, (SIZE[1] - h) // 2)


def board(role: str) -> Image.Image:
    out = Image.new("RGB", SIZE, GREEN)
    out.paste(on_green(Image.open(PIECES / "villageois_smith_face.webp")), slot(False))
    out.paste(on_green(mock(role)), slot(True))
    return out


# figures keyed from the board's whole right half (their tool reaches past the mock-up's crop)
WHOLE = {"soldier"}
# image 2: a second villager in the same hand (the soldier's own shipped figure for him)
REF2 = {"soldier": "champion"}


def ref2(role: str) -> Image.Image:
    out = Image.new("RGB", (384, 576), GREEN)
    who = REF2.get(role, "sage")
    out.paste(on_green(Image.open(PIECES / f"villageois_{who}_face.webp")), ((384 - round(300 * K)) // 2, slot(False)[1]))
    return out


def paint(attempt: int, roles: list[str]) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    jobs = []
    for role in roles:
        i1 = CACHE / f"{role}_in_a{attempt}.png"
        board(role).save(i1)
        i2 = CACHE / f"ref2_{REF2.get(role, 'sage')}.png"
        ref2(role).save(i2)
        jobs += [(role, i1, i2, CACHE / f"{role}_a{attempt}_c{i}.png", i) for i in range(I.CANDIDATES)]
    if any(o.exists() for _, _, _, o, _ in jobs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(jobs), max(I.RESERVE["klein"], each), f"g8l-25b workers a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            fs = [pool.submit(flux.generate, slug=f"g8l-25b/{role}_work", prompt=PROMPT.format(look=LOOK[role]), out=o,
                              width=SIZE[0], height=SIZE[1], attempts=1,
                              seed=flux.seed_for(f"g8l-25b/{role}_work") + 100 * attempt + i, references=(i1, i2),
                              submitted_log=responses, endpoint=I.KLEIN) for role, i1, i2, o, i in jobs]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for _, _, _, o, _ in jobs), "cost": entry["cost"]}))


def keyed(c: pathlib.Path, whole: bool = False) -> Image.Image:
    """The candidate's right figure back on the 768 sprite canvas, keyed off its green; `whole`: the board's whole right
    half, for a figure whose tool the model drew past the mock-up's crop (the soldier's sword)."""
    w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
    cw, ch = round(w * K), round(h * K)
    x0, y0 = slot(True)
    full = Image.open(c).convert("RGB").resize(SIZE, Image.LANCZOS)
    if whole:
        box = (SIZE[0] // 2, 0, SIZE[0], SIZE[1])
        at = (round(CROP[0] + (box[0] - x0) / K), round(CROP[1] + (box[1] - y0) / K))
    else:
        box, at = (x0, y0, x0 + cw, y0 + ch), CROP[:2]
    rgb = full.crop(box)
    rgb = rgb.resize((round(rgb.width / K), round(rgb.height / K)), Image.LANCZOS)
    r, g, b = rgb.split()
    # keyed as G8L-19b's villagers: background where green leads red and blue by 40 or more, spill pulled back
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    g2 = ImageChops.darker(g, ImageChops.add(r.point(lambda v: v // 2), b.point(lambda v: v // 2)).point(lambda v: min(255, v + 20)))
    piece = Image.merge("RGBA", (r, g2, b, alpha))
    out = Image.new("RGBA", (768, 768 + 64), (0, 0, 0, 0))
    out.alpha_composite(piece, at)
    return out.crop((0, 0, 768, 768))


def sheet(attempt: int) -> None:
    rows = []
    for role in LOOK:
        cs = [CACHE / f"{role}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
        if not any(c.exists() for c in cs):
            continue
        cells = [Image.open(PIECES / "villageois_smith_face.webp").convert("RGBA").crop(CROP)]
        cells += [keyed(c).crop(CROP) for c in cs if c.exists()]
        rows.append(cells)
    w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
    s = Image.new("RGB", (w * max(len(r) for r in rows), h * len(rows)), (255, 0, 255))
    for j, cells in enumerate(rows):
        for i, c in enumerate(cells):
            s.paste(c, (i * w, j * h), c)
    s.save(CACHE / f"sheet_a{attempt}.png")
    print(CACHE / f"sheet_a{attempt}.png")


def pick(attempt: int, picks: dict) -> None:
    """The picked painting, keyed, kept beside this script (work/<role>.webp, never shipped): rigs.py cuts the parts
    from it and writes their provenance."""
    (HERE / "work").mkdir(exist_ok=True)
    for role, c in picks.items():
        keyed(CACHE / f"{role}_a{attempt}_c{c}.png", whole=role in WHOLE).save(HERE / "work" / f"{role}.webp", "WEBP", quality=92, method=6)
        PICKS[role] = {"attempt": attempt, "candidate": c}
        print("picked", role, attempt, c)
    (HERE / "work" / "picks.json").write_text(json.dumps(PICKS, indent=2) + "\n")


if __name__ == "__main__":
    cmd = sys.argv[1]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if cmd == "mock":
        CACHE.mkdir(parents=True, exist_ok=True)
        for role in LOOK:
            board(role).save(CACHE / f"mock_{role}.png")
        print(CACHE)
    elif cmd == "paint":
        paint(int(sys.argv[2]), sys.argv[3:] or list(LOOK))
    elif cmd == "sheet":
        sheet(int(sys.argv[2]))
    else:
        pick(int(sys.argv[2]), {k: int(v) for k, v in (a.split("=") for a in sys.argv[3:])})
