"""G8L-21b: the capstone square at levels 10 (laid out), 11 (scaffold) and 12 (the crowning), painted by Klein.

    python3 -I paint2.py paint grand <attempt>      # level 12: image 1 blockout2 on green, image 2 the hall's mythic (style)
    python3 -I paint2.py paint chantier <attempt>   # level 11: image 1 the picked level 12 on green, one edit
    python3 -I paint2.py paint fondation <attempt>  # level 10: image 1 the picked level 12 on green, one edit
    python3 -I paint2.py sheet <slug> <attempt>     # <cache>/b_<slug>_sheet_a<attempt>.png, candidates keyed, on magenta
    python3 -I paint2.py pick <slug> <attempt> <c>  # accessoires/piece_monument[_chantier|_fondation].webp, .nuit.webp

Every paid call goes through iso_loop's guard (reserve, settle), probe g8l_21, 3 candidates, 576 x 1024 (exactly the
768 x 768 Klein tier's pixels, 0.008 $). Levels 10 and 11 are each one edit of the picked level 12, never chained.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld"), str(HERE)]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402
import blockout2 as B  # noqa: E402

PROBE = "g8l_21"
CACHE = I.L.WORK / "g8l-21"
ACC = ROOT / "assets/images/village/iso/accessoires"
SIZE = (B.W, B.H)
GREEN = (0, 180, 0)
STYLE = ROOT / "content/village/buildings/heroes_hall/mythic.jour.webp"
OUT = {"grand": "piece_monument", "chantier": "piece_monument_chantier", "fondation": "piece_monument_fondation"}

STYLE_LINE = ("hand-painted, inked like a Belgian comic, muted earthy colours, dark fantasy, light from the upper left")
KEEP = ("Keep the same paved square, its size and outline, the same position, scale and camera, the same light from the "
        "upper left. Flat green background.")
PROMPTS = {
    "grand": (
        "Image 1 is a flat-shaded blockout on a flat green background: it fixes the exact shape, the camera angle seen "
        "from above at an angle, the framing and the size of one object. Image 2 shows the painting style to copy: "
        f"{STYLE_LINE}. Paint the object of image 1 in that style: a square of worn grey-brown flagstones; on it three "
        "broad steps of weathered warm grey cut stone and a tall square pedestal of the same stone with a carved "
        "cornice; on top a colossal statue of dark weathered brown bronze, worn paler on its edges, a bare-headed "
        "warrior with a stern face and short hair, a heavy cloak, a round shield on the left arm, the "
        "right arm raising a long sword to the sky. At the left and right corners of the square, two black wrought iron "
        "braziers on three legs, each a bowl of burning logs with real orange flames. Behind the statue, two dark wine "
        "red cloth banners hang from black iron poles, lower than the statue's shoulders. Everything dull, aged and "
        "matte, nothing shiny or gilded, and nothing green on the object: no moss, no patina. Every part stays at the place and size it has in image 1, the same silhouette. "
        "A soft dark contact shadow lies to the lower right. Flat green background."),
    "chantier": (
        "Image 1 is a hand-painted object on a flat green background, inked like a Belgian comic, seen from above at an "
        "angle. Show it still being built: a scaffold of rough timber poles, planks and lashings stands round the "
        "pedestal and the statue, up to the statue's chest, with a wooden ladder and a wooden pulley with a rope; a "
        "pale canvas sheet tied with ropes still wraps the statue's lower half and cloak, while the bronze head, the "
        "raised sword arm and the sword are already uncovered; one of the two wine red banners hangs half raised on its "
        "pole with a rope; a wheelbarrow, a stack of cut stone blocks, mallets and a bucket stand on the paving; the "
        "left brazier burns, the right one is empty and cold. " + KEEP),
    "fondation": (
        "Image 1 is a flat-shaded blockout on a flat green background: it fixes the exact shape, the camera angle, the "
        "framing and the size of one object. Image 2 shows its materials and painting style: hand-painted, inked like "
        "a Belgian comic, muted earthy colours, light from the upper left. Paint the object of image 1 with the "
        "materials of image 2: the same square of worn grey-brown flagstones, at exactly the size, outline and place it "
        "has in image 1; on it the lowest broad step of warm grey cut stone and the first two courses of a pedestal, "
        "unfinished and open on top; a few stacks of squared stone blocks on the paving, a small wooden cart with one "
        "stone block, a mason's bench with mallets and chisels; at the left and right corners, two plain black wrought "
        "iron posts each holding a small square iron lantern with a candle. Every part stays at the place and size it "
        "has in image 1. Flat green background."),
}


def flat(src: pathlib.Path, size=None) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    out = bg.convert("RGB")
    return out.resize(size, Image.LANCZOS) if size else out


def inputs(slug: str, attempt: int) -> tuple[pathlib.Path, ...]:
    i1 = CACHE / f"b_{slug}_in_a{attempt}.png"
    if slug == "grand":
        B.draw(True).convert("RGB").save(i1)
        i2 = CACHE / f"b_{slug}_style.png"
        flat(STYLE, (448, 576)).save(i2)
        return (i1, i2)
    if slug == "fondation":  # Klein redrew the square steeper from the finished sprite: the geometry comes from a blockout
        B.draw(True, "fondation").convert("RGB").save(i1)
        flat(ACC / "piece_monument.webp").save(CACHE / f"b_{slug}_style.png")
        return (i1, CACHE / f"b_{slug}_style.png")
    flat(ACC / "piece_monument.webp").save(i1)
    return (i1,)


def paint(slug: str, attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    outs = [CACHE / f"b_{slug}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    refs = inputs(slug, attempt)
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-21b {slug} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    key = f"g8l-21b/{slug}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=key, prompt=PROMPTS[slug], out=o, width=SIZE[0], height=SIZE[1],
                              attempts=1, seed=flux.seed_for(key) + 100 * attempt + i, references=refs,
                              submitted_log=responses, endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                try:
                    f.result()
                except Exception as error:  # one failed candidate never loses the others' cost
                    print("candidate failed:", error)
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def keyed(c: pathlib.Path) -> Image.Image:
    """The candidate keyed off its green (green leading red and blue by 40 or more is background), the edge softened
    one pixel and the spill pulled back. shortcut: a few faint specks round the statue's head survive (no island
    filter without numpy); invisible at 0.22 dp per px, add one if a larger piece shows them."""
    rgb = Image.open(c).convert("RGB").resize(SIZE, Image.LANCZOS)
    r, g, b = rgb.split()
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    # Klein paints these backgrounds a muted olive, not studio green: green leads by 25 to 40 there, while the stone,
    # bronze and paving it paints lead by 6 or less (measured on the a2 candidates)
    alpha = lead.point(lambda v: 0 if v >= 18 else (255 if v <= 6 else round(255 * (18 - v) / 12)))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    g2 = ImageChops.darker(g, ImageChops.add(r.point(lambda v: v // 2), b.point(lambda v: v // 2)).point(lambda v: min(255, v + 20)))
    # Klein's green is not flat: the faint haze it leaves (alpha under 48) is background, and so is anything fading
    # toward the canvas border (a ground patch painted to the edge would end on a straight cut)
    alpha = alpha.point(lambda v: 0 if v < 48 else v).filter(ImageFilter.GaussianBlur(0.5))
    border = Image.new("L", SIZE, 0)
    border.paste(255, (28, 28, SIZE[0] - 28, SIZE[1] - 28))
    border = border.filter(ImageFilter.GaussianBlur(10))
    return Image.merge("RGBA", (r, g2, b, ImageChops.multiply(alpha, border)))


def sheet(slug: str, attempt: int) -> None:
    cells = [keyed(CACHE / f"b_{slug}_a{attempt}_c{i}.png") for i in range(I.CANDIDATES)
             if (CACHE / f"b_{slug}_a{attempt}_c{i}.png").exists()]
    cells.insert(0, B.draw(False) if slug == "grand" else Image.open(ACC / "piece_monument.webp").convert("RGBA"))
    w, h = SIZE
    s = Image.new("RGB", (w * len(cells), h), (255, 0, 255))
    for i, c in enumerate(cells):
        bg = Image.new("RGBA", c.size, (255, 0, 255, 255))
        bg.alpha_composite(c)
        s.paste(bg.convert("RGB"), (i * w, 0))
    s.save(CACHE / f"b_{slug}_sheet_a{attempt}.png")
    print(CACHE / f"b_{slug}_sheet_a{attempt}.png")


def night(day: Image.Image, slug: str) -> Image.Image:
    """The night from the day: relight's grade with the day's own fires kept (no ground-pool rim, so the stone never
    glows by itself), then warm light added where a fire throws it: round each lit brazier or lantern, on the paving and
    the steps, and for the finished statue an uplight on the figure, strongest at its feet and fading up to the sword
    (the day colours times LUEUR, added). Alpha identical."""
    import math
    import relight as R
    w, h = day.size
    # the day's own lights are kept only round the real fires and lanterns: elsewhere the key also caught pale warm
    # stone on the pedestal, which then glowed like lit windows (round 2 night)
    kept = R.rallumer(day).convert("RGB")
    out = R.nuit(day.convert("RGBA"), None).convert("RGB")
    fires = Image.new("L", (w, h), 0)
    from PIL import ImageDraw
    fd = ImageDraw.Draw(fires)
    spots = {"grand": [B.p(-0.8, 0.8), B.p(0.8, -0.8)], "chantier": [B.p(-0.8, 0.8)],
             "fondation": [B.p(-1, 1), B.p(1, -1)]}[slug]
    up = 40 if slug == "fondation" else 26
    for x, y in spots:
        fd.ellipse((x - 70, y - up * B.K - 90, x + 70, y - up * B.K + 50), fill=255)
    out = Image.composite(kept, out, fires.filter(ImageFilter.GaussianBlur(12)))
    left, right = B.p(-0.8, 0.8), B.p(0.8, -0.8)
    lights = []
    if slug in ("grand", "chantier"):  # the braziers: their flames stand 26 dp up
        for (x, y) in ((left, right) if slug == "grand" else (left,)):
            lights += [((x, y - 26 * B.K), 26 * B.K, 0.9), ((x, y - 4 * B.K), 30 * B.K, 0.5)]
    if slug == "fondation":  # the lantern heads on the square's side corners, 40 dp up, and their pool on the paving
        for (x, y) in (B.p(-1, 1), B.p(1, -1)):
            lights += [((x, y - 40 * B.K), 14 * B.K, 0.8), ((x, y), 28 * B.K, 0.45)]
    fx, fy = B.p(0, 0, 56)

    def weight(x: int, y: int) -> float:
        v = sum(g * math.exp(-0.5 * ((x - cx) ** 2 + (y - cy) ** 2) / r ** 2) for (cx, cy), r, g in lights)
        if slug == "grand" and abs(x - fx) < 34 * B.K and y < fy + 6 * B.K:
            up = (fy - y) / (120 * B.K)  # 0 at the figure's feet, 1 at the sword's tip
            v += max(0.0, 1.1 - 0.85 * up) * math.exp(-0.5 * ((x - fx) / (22 * B.K)) ** 2)
        return v

    small = Image.new("L", (w // 4, h // 4))
    small.putdata([min(255, round(255 * weight(4 * x + 2, 4 * y + 2))) for y in range(h // 4) for x in range(w // 4)])
    f = small.resize((w, h), Image.BILINEAR)
    lit = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", (w, h), R.LUEUR))
    out = ImageChops.add(out, ImageChops.multiply(lit, Image.merge("RGB", (f, f, f)))).convert("RGBA")
    out.putalpha(day.getchannel("A"))
    return out


def pick(slug: str, attempt: int, c: int) -> None:
    day = keyed(CACHE / f"b_{slug}_a{attempt}_c{c}.png")
    name = OUT[slug]
    day.save(ACC / f"{name}.webp", "WEBP", quality=90, method=6)
    day = Image.open(ACC / f"{name}.webp").convert("RGBA")
    night(day, slug).save(ACC / f"{name}.nuit.webp", "WEBP", quality=90, method=6)
    assert Image.open(ACC / f"{name}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
    side = CACHE / f"b_{slug}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    src = ("the G8L-21b blockout (blockout2.py) on green, image 2 content/village/buildings/heroes_hall/mythic.jour.webp "
           "for style") if slug == "grand" else (
        "the G8L-21b foundation blockout (blockout2.py --fondation) on green, image 2 "
        "assets/images/village/iso/accessoires/piece_monument.webp for materials") if slug == "fondation" else (
        "assets/images/village/iso/accessoires/piece_monument.webp on green")
    rel = f"assets/images/village/iso/accessoires/{name}"
    sidecar = json.loads(side.read_text()) if side.exists() else {}
    prov[f"{rel}.webp"] = {
        **sidecar,
        "derived_from": src,
        "how": (f"G8L-21b: painted by Klein (docs/architecture/engine/g8-look/tracks/g8l-21/paint2.py, {slug}, attempt "
                f"{attempt}, candidate {c}, seed {seed}), keyed off its green on the 576 x 1024 piece canvas, WebP q90."),
    }
    prov[f"{rel}.nuit.webp"] = {
        "model": "none (offline relight)",
        "derived_from": f"{rel}.webp",
        "how": ("G8L-21b: its night, rebuilt from the day by scripts/bld/relight.py rallumer (the family grade, the "
                "day's own fires kept by the emissive key, no ground-pool rim), then warm light added round each lit "
                "brazier or lantern and, on the finished statue, an uplight from its feet (paint2.py night); alpha "
                "identical."),
    }
    prov_path.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    print("picked", slug, attempt, c)


if __name__ == "__main__":
    cmd, slug, rest = sys.argv[1], sys.argv[2], [int(a) for a in sys.argv[3:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    assert slug in OUT, slug
    {"paint": lambda: paint(slug, rest[0]), "sheet": lambda: sheet(slug, rest[0]),
     "pick": lambda: pick(slug, rest[0], rest[1])}[cmd]()
