"""G8L-21: the capstone (level 12) and its scaffolded plinth (level 11), painted by Klein.

    python3 -I paint.py paint monument <attempt>     # image 1 the blockout on green, image 2 the hall's mythic (style)
    python3 -I paint.py paint chantier <attempt>     # image 1 the picked monument on green: the same, under scaffold
    python3 -I paint.py sheet <slug> <attempt>       # <cache>/<slug>_sheet_a<attempt>.png, candidates keyed, on magenta
    python3 -I paint.py pick <slug> <attempt> <c>    # accessoires/piece_<...>.webp keyed, .nuit.webp by relight

Every paid call goes through iso_loop's guard (reserve, settle), probe g8l_21, 3 candidates, 448 x 960 (under the
768 x 768 Klein tier, 0.008 $). The canvas is the blockout's: the foot on the 212/220 line, 4.5 px per dp.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld"), str(HERE)]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402
import blockout as B  # noqa: E402

PROBE = "g8l_21"
CACHE = I.L.WORK / "g8l-21"
ACC = ROOT / "assets/images/village/iso/accessoires"
SIZE = (B.W, B.H)
GREEN = (0, 180, 0)
STYLE = ROOT / "content/village/buildings/heroes_hall/mythic.jour.webp"
OUT = {"monument": "piece_monument", "chantier": "piece_monument_chantier"}

PROMPTS = {
    "monument": (
        "Image 1 is a flat-shaded blockout on a flat green background: it fixes the exact shape, the camera angle seen "
        "from above at an angle, the framing and the size of one object. Image 2 shows the painting style to copy: "
        "hand-painted, inked like a Belgian comic, warm muted colours, light from the upper left. Paint the object of "
        "image 1 in the style of image 2: two wide steps of warm honey-coloured cut stone, on them a tall square "
        "pedestal of the same stone blocks with a carved cornice; two long crimson cloth banners with gold borders "
        "hang down its two front faces; on top stands a larger than life statue in dark weathered bronze with golden "
        "highlights, a warrior in a long cloak, a round shield on the left arm, the right arm raising a long sword "
        "straight up to the sky. On the lower step, at the left and right corners, two tall black iron poles each "
        "hold an iron bowl full of bright orange and yellow flames. Every part stays at the place and size it has in "
        "image 1, the same silhouette, the same position on the image. The faces turned to the left are lit, the "
        "faces turned to the right are in soft shadow, a soft dark contact shadow lies on the ground to the lower "
        "right, and a small patch of trodden earth and flagstones lies under the steps. Flat green background."),
    "chantier": (
        "Image 1 is a hand-painted object on a flat green background, inked like a Belgian comic, seen from above at "
        "an angle. Wrap the statue on top of the pedestal completely in a pale undyed canvas sheet tied with ropes, so "
        "only a tall draped shape shows; take away the two crimson banners; the two iron bowls on their poles are "
        "empty and cold. Build a scaffold of rough timber poles, planks and lashings all around the pedestal and the "
        "draped shape, up to the shape's shoulders, with a wooden ladder at the front and a small wooden pulley with a "
        "rope at the top; a few cut stone blocks and a wooden crate lie on the lower step. Keep the same steps, the "
        "same stone pedestal and cornice, the same position, scale and camera, the same light from the upper left. "
        "Flat green background."),
}


def flat(src: pathlib.Path, size=None) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    out = bg.convert("RGB")
    return out.resize(size, Image.LANCZOS) if size else out


def inputs(slug: str, attempt: int) -> tuple[pathlib.Path, ...]:
    i1 = CACHE / f"{slug}_in_a{attempt}.png"
    if slug == "monument":
        B.draw(True, False).convert("RGB").save(i1)
        i2 = CACHE / f"{slug}_style.png"
        flat(STYLE, (448, 576)).save(i2)
        return (i1, i2)
    flat(ACC / "piece_monument.webp").save(i1)
    return (i1,)


def paint(slug: str, attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    outs = [CACHE / f"{slug}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    refs = inputs(slug, attempt)
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-21 {slug} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    key = f"g8l-21/{slug}"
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
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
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
    cells = [keyed(CACHE / f"{slug}_a{attempt}_c{i}.png") for i in range(I.CANDIDATES)
             if (CACHE / f"{slug}_a{attempt}_c{i}.png").exists()]
    cells.insert(0, B.draw(False, slug == "chantier") if slug == "monument" else Image.open(ACC / "piece_monument.webp").convert("RGBA"))
    w, h = SIZE
    s = Image.new("RGB", (w * len(cells), h), (255, 0, 255))
    for i, c in enumerate(cells):
        bg = Image.new("RGBA", c.size, (255, 0, 255, 255))
        bg.alpha_composite(c)
        s.paste(bg.convert("RGB"), (i * w, 0))
    s.save(CACHE / f"{slug}_sheet_a{attempt}.png")
    print(CACHE / f"{slug}_sheet_a{attempt}.png")


def night(day: Image.Image, fires: bool = True) -> Image.Image:
    """The night from the day: relight's grade with the day's own fires kept and the warm rim of a ground pool at the
    foot, then the braziers' light thrown on the pedestal and the statue (a Gaussian round each flame and a softer one
    up the statue, the day colours lit by LUEUR, added); the trophy's night light, baked. Alpha identical."""
    import math
    import relight as R
    foot = (round(B.FOOT[0]), round(B.FOOT[1]))
    out = R.rallumer(day, ancre=foot).convert("RGB")
    if not fires:  # the scaffold's bowls are cold: the pool's rim only
        out = out.convert("RGBA")
        out.putalpha(day.getchannel("A"))
        return out
    w, h = day.size
    flames = [B.p(-0.4, 0.4, 6), B.p(0.4, -0.4, 6)]
    statue = B.p(0, 0, B.TOP_Z + 40)
    lights = [((x, y - 120), 120, 0.85) for x, y in flames] + [(statue, 170, 0.45)]

    def weight(x: int, y: int) -> int:
        v = sum(g * math.exp(-0.5 * ((x - cx) ** 2 + (y - cy) ** 2) / r ** 2) for (cx, cy), r, g in lights)
        return min(255, round(255 * v))

    small = Image.new("L", (w // 4, h // 4))
    small.putdata([weight(4 * x + 2, 4 * y + 2) for y in range(h // 4) for x in range(w // 4)])
    f = small.resize((w, h), Image.BILINEAR)
    lit = ImageChops.multiply(day.convert("RGB"), Image.new("RGB", (w, h), R.LUEUR))
    out = ImageChops.add(out, ImageChops.multiply(lit, Image.merge("RGB", (f, f, f))))
    out = out.convert("RGBA")
    out.putalpha(day.getchannel("A"))
    return out


def pick(slug: str, attempt: int, c: int) -> None:
    day = keyed(CACHE / f"{slug}_a{attempt}_c{c}.png")
    name = OUT[slug]
    day.save(ACC / f"{name}.webp", "WEBP", quality=90, method=6)
    day = Image.open(ACC / f"{name}.webp").convert("RGBA")
    night(day, slug == "monument").save(ACC / f"{name}.nuit.webp", "WEBP", quality=90, method=6)
    assert Image.open(ACC / f"{name}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes()
    side = CACHE / f"{slug}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    prov_path = ROOT / "scripts/provenance.json"
    prov = json.loads(prov_path.read_text())
    src = ("the G8L-21 blockout (blockout.py) on green, image 2 content/village/buildings/heroes_hall/mythic.jour.webp "
           "for style") if slug == "monument" else "assets/images/village/iso/accessoires/piece_monument.webp on green"
    rel = f"assets/images/village/iso/accessoires/{name}"
    sidecar = json.loads(side.read_text()) if side.exists() else {}
    prov[f"{rel}.webp"] = {
        **sidecar,
        "derived_from": src,
        "how": (f"G8L-21: painted by Klein (docs/architecture/engine/g8-look/tracks/g8l-21/paint.py, {slug}, attempt "
                f"{attempt}, candidate {c}, seed {seed}), keyed off its green on the 448 x 960 piece canvas, WebP q90."),
    }
    prov[f"{rel}.nuit.webp"] = {
        "model": "none (offline relight)",
        "derived_from": f"{rel}.webp",
        "how": ("G8L-21: its night, rebuilt from the day by scripts/bld/relight.py rallumer: the family grade, the "
                "day's own fires kept by the emissive key, the warm rim of a ground pool at the foot; alpha identical."),
    }
    prov_path.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    print("picked", slug, attempt, c)


if __name__ == "__main__":
    cmd, slug, rest = sys.argv[1], sys.argv[2], [int(a) for a in sys.argv[3:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    assert slug in OUT, slug
    {"paint": lambda: paint(slug, rest[0]), "sheet": lambda: sheet(slug, rest[0]),
     "pick": lambda: pick(slug, rest[0], rest[1])}[cmd]()
