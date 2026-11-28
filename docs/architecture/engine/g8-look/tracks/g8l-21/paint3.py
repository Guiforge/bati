"""G8L-21c (round 3): the capstone square, lighter by day and dressed for the feast, at levels 10 (laid out), 11 (scaffold) and 12 (the crowning), painted by Klein.

    python3 -I paint3.py paint grand <attempt>      # level 12: image 1 blockout2 on green, image 2 the hall's mythic (style)
    python3 -I paint3.py paint chantier <attempt>   # level 11: image 1 the picked level 12 on green, one edit
    python3 -I paint3.py paint fondation <attempt>  # level 10: image 1 the picked level 12 on green, one edit
    python3 -I paint3.py sheet <slug> <attempt>     # <cache>/b_<slug>_sheet_a<attempt>.png, candidates keyed, on magenta
    python3 -I paint3.py pick <slug> <attempt> <c>  # accessoires/piece_monument[_chantier|_fondation].webp, .nuit.webp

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
DRESS = ("Dress the square for a feast in muted old colours: around its edges, short black iron posts carry swags "
         "of deep wine red and old gold cloth pennants on ropes; at the foot of the pedestal lie wreaths of dark red and "
         "cream flowers, baskets of bread and small offerings; two more wine red banners with old gold borders hang on "
         "tall iron poles at the square's left and right corners. No bright primary colours.")
PROMPTS = {
    "grand": (
        "Image 1 is a flat-shaded blockout on a flat green background: it fixes the exact shape, the camera angle seen "
        "from above at an angle, the framing and the size of one object. Image 2 shows the painting style to copy: "
        f"{STYLE_LINE}. Paint the object of image 1 in that style: a square of worn pale grey flagstones; on it three "
        "broad steps and a tall square pedestal of pale cream limestone with a carved cornice, bright in the sun; on "
        "top a colossal statue of warm weathered bronze, a bare-headed bearded warrior in a heavy cloak, a round shield "
        "on the left arm, the right arm raising a long sword to the sky. The sun comes from the upper left: the "
        "statue's lit side shines with warm golden brown highlights on the face, shoulders, shield rim and sword, its "
        "shadowed side is dark brown with a little blue grey patina in the folds. At the left and right corners of "
        "the square, two black wrought iron braziers on three legs, each a bowl of burning logs with real orange "
        f"flames. {DRESS} Everything aged and matte. Every part stays at the place and size it has in image 1. A "
        "soft dark contact shadow lies to the lower right. Flat green background."),
    "chantier": (
        "Image 1 is a hand-painted object on a flat green background, inked like a Belgian comic, seen from above at an "
        "angle. Show it still being built: take away the feast dressing (the pennant ropes, the flowers, the offerings "
        "and the corner banners); a scaffold of rough timber poles, planks and lashings stands round the pedestal and "
        "the statue, up to the statue's chest, with a wooden ladder and a wooden pulley with a rope; a pale canvas "
        "sheet tied with ropes still wraps the statue's lower half and cloak, while the bronze head, the raised sword "
        "arm and the sword are already uncovered; one wine red banner hangs half raised on a pole with a rope; a "
        "wheelbarrow, a stack of cut stone blocks, mallets and a bucket stand on the paving; the left brazier burns, "
        "the right one is empty and cold. " + KEEP),
    "fondation": (
        "Image 1 is a flat-shaded blockout on a flat green background: it fixes the exact shape, the camera angle, the "
        "framing and the size of one object. Image 2 shows its materials and painting style: hand-painted, inked like "
        "a Belgian comic, muted earthy colours, light from the upper left. Paint the object of image 1 as a busy "
        "masons' worksite with the materials of image 2: the same square of pale grey flagstones, at exactly the size, "
        "outline and place it has in image 1, fenced all round its edge by wooden stakes joined with a rope hung with "
        "small wine red rag flags; in the middle the lowest broad step of pale cream limestone and the first two "
        "courses of a pedestal, unfinished and open on top; a tall timber tripod hoist with a rope and a hanging stone "
        "block over it; stacks of squared stone blocks; a small square canvas tent for the masons at the back corner; a "
        "wooden cart with a stone block; a mason's bench with mallets and chisels; a wooden notice board on a post with "
        "a wine red herald's pennant; at the left and right corners, two plain black wrought iron posts each holding a "
        "small square iron lantern with a candle. Every part of image 1 stays at its place and size. Flat green "
        "background."),
}


def flat(src: pathlib.Path, size=None) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    out = bg.convert("RGB")
    return out.resize(size, Image.LANCZOS) if size else out


def inputs(slug: str, attempt: int) -> tuple[pathlib.Path, ...]:
    i1 = CACHE / f"c_{slug}_in_a{attempt}.png"
    if slug == "grand":
        B.draw(True).convert("RGB").save(i1)
        i2 = CACHE / f"c_{slug}_style.png"
        flat(STYLE, (448, 576)).save(i2)
        return (i1, i2)
    if slug == "fondation":  # Klein redrew the square steeper from the finished sprite: the geometry comes from a blockout
        B.draw(True, "fondation").convert("RGB").save(i1)
        flat(ACC / "piece_monument.webp").save(CACHE / f"c_{slug}_style.png")
        return (i1, CACHE / f"c_{slug}_style.png")
    flat(ACC / "piece_monument.webp").save(i1)
    return (i1,)


def paint(slug: str, attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    outs = [CACHE / f"c_{slug}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    refs = inputs(slug, attempt)
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-21c {slug} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    key = f"g8l-21c/{slug}"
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


def islands(alpha: Image.Image, keep: int = 60) -> Image.Image:
    """L mask, 255 on the opaque islands of at least `keep` cells of 4 x 4 px, 0 elsewhere: drops the specks Klein
    leaves in the background (a flood fill on the quarter-size grid, no numpy here)."""
    w, h = alpha.width // 4, alpha.height // 4
    g = alpha.resize((w, h), Image.BOX).point(lambda v: 1 if v > 40 else 0).load()
    seen, out = set(), Image.new("L", (w, h), 0)
    o = out.load()
    for y0 in range(h):
        for x0 in range(w):
            if not g[x0, y0] or (x0, y0) in seen:
                continue
            stack, comp = [(x0, y0)], []
            seen.add((x0, y0))
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and g[nx, ny] and (nx, ny) not in seen:
                        seen.add((nx, ny))
                        stack.append((nx, ny))
            if len(comp) >= keep:
                for x, y in comp:
                    o[x, y] = 255
    return out.filter(ImageFilter.MaxFilter(3)).resize(alpha.size, Image.NEAREST)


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
    # the blue grey patina asked for in the folds leads green a little: close the pinholes it leaves inside the body
    # (a 7 px closing of the solid mask), never past its outline
    solid = alpha.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    alpha = ImageChops.lighter(alpha, solid)
    alpha = ImageChops.multiply(alpha, islands(alpha))
    border = Image.new("L", SIZE, 0)
    border.paste(255, (28, 28, SIZE[0] - 28, SIZE[1] - 28))
    border = border.filter(ImageFilter.GaussianBlur(10))
    return Image.merge("RGBA", (r, g2, b, ImageChops.multiply(alpha, border)))


def sheet(slug: str, attempt: int) -> None:
    cells = [keyed(CACHE / f"c_{slug}_a{attempt}_c{i}.png") for i in range(I.CANDIDATES)
             if (CACHE / f"c_{slug}_a{attempt}_c{i}.png").exists()]
    cells.insert(0, B.draw(False) if slug == "grand" else Image.open(ACC / "piece_monument.webp").convert("RGBA"))
    w, h = SIZE
    s = Image.new("RGB", (w * len(cells), h), (255, 0, 255))
    for i, c in enumerate(cells):
        bg = Image.new("RGBA", c.size, (255, 0, 255, 255))
        bg.alpha_composite(c)
        s.paste(bg.convert("RGB"), (i * w, 0))
    s.save(CACHE / f"c_{slug}_sheet_a{attempt}.png")
    print(CACHE / f"c_{slug}_sheet_a{attempt}.png")


def night(day: Image.Image, slug: str) -> Image.Image:
    """The night from the day, lit by its own fires (round 3: modelled, not a flat wash).

    The family grade (relight's `nuit`), the day's own lights kept only round the real flames (the key also catches
    pale stone), then each brazier (26 dp up) or lantern (40 dp up) adds the day colours times LUEUR with an uneven
    falloff: wide to the sides, short downward to the paving, longer upward but fading, so the plinth and the legs
    take the most and the sword the least. The paving behind the pedestal, seen from each source, is in its shadow:
    a band along the ray from the source's foot past the pedestal, where that source adds almost nothing. Alpha
    identical. No flicker: a baked sprite cannot carry one (decor props have no effect anchor)."""
    import math
    from PIL import ImageDraw
    import relight as R
    w, h = day.size
    kept = R.rallumer(day).convert("RGB")
    out = R.nuit(day.convert("RGBA"), None).convert("RGB")
    k = B.K
    if slug == "fondation":
        sources = [(B.p(-1, 1), 40, 0.75, 34), (B.p(1, -1), 40, 0.75, 34)]
    else:
        both = [(B.p(-0.8, 0.8), 26, 1.25, 52), (B.p(0.8, -0.8), 26, 1.25, 52)]
        sources = both if slug == "grand" else both[:1]
    fires = Image.new("L", (w, h), 0)
    fd = ImageDraw.Draw(fires)
    for (x, y), up, _, _ in sources:
        fd.ellipse((x - 70, y - up * k - 90, x + 70, y - up * k + 50), fill=255)
    out = Image.composite(kept, out, fires.filter(ImageFilter.GaussianBlur(12)))
    cx, cy = B.C
    half = 0.36 * 24 * k  # the pedestal's half width on screen

    def light(x: float, y: float) -> float:
        v = 0.0
        for (gx, gy), up, gain, reach in sources:
            fx, fy = gx, gy - up * k
            dx, dy = x - fx, y - fy
            sy = (reach * 1.15 if dy < 0 else reach * 0.55) * k  # up the figure longer than down to the paving
            e = gain * math.exp(-0.5 * ((dx / (reach * k)) ** 2 + (dy / sy) ** 2))
            if slug != "fondation" and y > cy - 30 * k:  # the pedestal's shadow on the paving, away from this fire
                ax, ay = cx - gx, cy - gy
                qx, qy = x - gx, y - gy
                t = (qx * ax + qy * ay) / (ax * ax + ay * ay)
                if t > 1.0 and abs(qx * ay - qy * ax) / math.hypot(ax, ay) < half * (0.8 + 0.4 * (t - 1)):
                    e *= 0.15
            v += e
        return v

    small = Image.new("L", (w // 4, h // 4))
    small.putdata([min(255, round(255 * light(4 * x + 2, 4 * y + 2))) for y in range(h // 4) for x in range(w // 4)])
    f = small.resize((w, h), Image.BILINEAR)
    lit = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", (w, h), R.LUEUR))
    out = ImageChops.add(out, ImageChops.multiply(lit, Image.merge("RGB", (f, f, f)))).convert("RGBA")
    out.putalpha(day.getchannel("A"))
    return out


def pick(slug: str, attempt: int, c: int) -> None:
    day = keyed(CACHE / f"c_{slug}_a{attempt}_c{c}.png")
    name = OUT[slug]
    day.save(ACC / f"{name}.webp", "WEBP", quality=90, method=6)
    day = Image.open(ACC / f"{name}.webp").convert("RGBA")
    night(day, slug).save(ACC / f"{name}.nuit.webp", "WEBP", quality=90, method=6)
    assert Image.open(ACC / f"{name}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
    side = CACHE / f"c_{slug}_a{attempt}_c{c}.json"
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
        "how": (f"G8L-21c: painted by Klein (docs/architecture/engine/g8-look/tracks/g8l-21/paint3.py, {slug}, attempt "
                f"{attempt}, candidate {c}, seed {seed}), keyed off its green on the 576 x 1024 piece canvas, WebP q90."),
    }
    prov[f"{rel}.nuit.webp"] = {
        "model": "none (offline relight)",
        "derived_from": f"{rel}.webp",
        "how": ("G8L-21c: its night, rebuilt from the day (paint3.py night): relight's family grade, the day's own "
                "lights kept round the flames only, then each brazier or lantern adds warm light with an uneven "
                "falloff (wide, short down, long and fading up) and the pedestal's shadow on the paving; alpha "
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
