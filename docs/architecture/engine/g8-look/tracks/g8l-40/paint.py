"""G8L-40: Klein repaint of the monument's level 10 worksite, through iso_loop's guard (probe g8l_40, task cap 0.40 $).

    python3 -I paint.py worksite <attempt> [--dry]   # 3 candidates of monument_fondation, whole canvas on magenta
    python3 -I paint.py cut <attempt>                # each candidate keyed out on the canvas (cache only), and a sheet
    python3 -I paint.py apply <attempt> <i>          # candidate i as monument_fondation.jour.webp, its night rebuilt

The canvas (576 x 1024) is sent on flat magenta at 1.25 times (720 x 1280, Klein's 1536 tier), so the paved square, the
anchor (234, 825) and the footprint stay where they are; the crane may rise into the empty top half. The night is
rebuilt from the chosen day by scripts/bld/relight.py rallumer (famille_jour's grade, the day's lights kept, the pool's
rim at the anchor), so night alpha equals day alpha. Renders land in ~/.cache/bati-art-loop/iso/g8l-40.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_40"
CAP = 0.40
CACHE = I.L.WORK / "g8l-40"
KEY = (255, 0, 255)
SPRITE = ROOT / "content" / "village" / "buildings" / "campfire" / "monument_fondation"
ANCHOR = (234, 825)
SIZE = (720, 1280)
PROMPT = (
    "Image 1 is a hand-painted isometric building site on a flat magenta background, inked like a Belgian comic, seen "
    "from above at an angle. Repaint it as the worksite of a great monument, a place that reads at a glance as a promise. "
    "On the same paved diamond, with the same size, place and edges: the square footprint of the monument marked out on "
    "the paving with a low fence of timber posts and rope all round it, a gap at the front; inside it, the first course of "
    "the plinth already standing, a neat square base of pale dressed stone blocks one course high, level and clean; a "
    "tall wooden crane, a timber mast with a long jib and a hanging rope and hook lifting a stone block, rising high into "
    "the empty space above the site, its top near the top of the image; a two-wheeled wooden cart loaded with cut stone "
    "blocks at one side; a few stacked blocks and the two lanterns and red banners at the front corners as they are. "
    "Same ink, same muted palette of pale stone, weathered wood and dark red cloth, light from the upper left, soft "
    "shadows to the lower right. No people, no glow, no magic. The background stays flat pure magenta."
)


def on_key(im: Image.Image) -> Image.Image:
    bg = Image.new("RGBA", im.size, KEY + (255,))
    bg.alpha_composite(im.convert("RGBA"))
    return bg.convert("RGB")


def spent() -> float:
    return float(json.loads(I.BUDGET.read_text()).get(PROBE, 0.0))


def worksite(attempt: int, dry: bool) -> None:
    if dry:
        print(PROMPT)
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    i1 = CACHE / f"in_worksite_a{attempt}.png"
    outs = [CACHE / f"worksite_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    on_key(Image.open(f"{SPRITE}.jour.webp")).resize(SIZE, Image.LANCZOS).save(i1)
    each = I.klein_price(*SIZE)
    if spent() + len(outs) * max(I.RESERVE["klein"], each) > CAP:
        sys.exit(f"task cap: {spent():.3f} spent, worksite would pass {CAP}")
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), "g8l-40/worksite", PROBE)
    batch["expected"] = each
    responses: list = []
    seed0 = flux.seed_for("g8l-40/worksite") + 100 * attempt
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug="g8l-40/worksite", prompt=PROMPT, out=o, width=SIZE[0], height=SIZE[1],
                              attempts=1, seed=seed0 + i, references=(i1,), submitted_log=responses, endpoint=I.KLEIN)
                  for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"worksite": attempt, "cost": entry["cost"], "probe_total": spent()}))


def keyed(src: pathlib.Path) -> Image.Image:
    """A candidate keyed out on the sprite's canvas: magenta to alpha (soft over 2 px), the fringe despilled."""
    im = Image.open(src).convert("RGB").resize((576, 1024), Image.LANCZOS)
    px = im.load()
    a = Image.new("L", im.size, 0)
    ap = a.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b = px[x, y]
            k = min(r, b) - g  # magenta-ness
            ap[x, y] = 0 if k > 120 else 255 if k < 40 else round(255 * (120 - k) / 80)
            spill = k - 4  # the key's pink spilled into the paint (lattice gaps, shadows): taken out of red and blue
            if spill > 0:
                px[x, y] = (r - spill, g, b - spill)
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert("RGBA")
    out.putalpha(a)
    return out


# Klein draws the paved diamond deeper than the grid's 2:1 (front corner 1011 against 990, side corners on the same
# row 871): a vertical scale about the corners' row brings the diamond back onto the plot (vertical things a little
# shorter, the anchor's corner exactly where it was). Measured on attempt 1 candidate 0 (bottom profiles per column).
FIT = {(1, 0): (871, 119 / 140)}


def fitted(im: Image.Image, attempt: int, i: int) -> Image.Image:
    row, k = FIT.get((attempt, i), (0, 1.0))
    if k == 1.0:
        return im
    h = round(im.height * k)
    small = im.resize((im.width, h), Image.LANCZOS)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.alpha_composite(small, (0, round(row - row * k)))
    return out


def cut(attempt: int) -> None:
    sheet = Image.new("RGBA", (576 * 4, 1024), (118, 150, 104, 255))
    sheet.alpha_composite(Image.open(f"{SPRITE}.jour.webp").convert("RGBA"), (0, 0))
    for i in range(I.CANDIDATES):
        src = CACHE / f"worksite_a{attempt}_c{i}.png"
        if src.exists():
            k = fitted(keyed(src), attempt, i)
            k.save(CACHE / f"worksite_a{attempt}_c{i}_cut.png")
            sheet.alpha_composite(k, (576 * (i + 1), 0))
    sheet.convert("RGB").resize((1152, 512), Image.LANCZOS).save(CACHE / f"worksite_a{attempt}_sheet.png")
    print(CACHE / f"worksite_a{attempt}_sheet.png")


def apply(attempt: int, i: int) -> None:
    from relight import rallumer  # noqa: E402
    day = Image.open(CACHE / f"worksite_a{attempt}_c{i}_cut.png").convert("RGBA")
    day.save(f"{SPRITE}.jour.webp", "WEBP", quality=90, method=6)
    day = Image.open(f"{SPRITE}.jour.webp").convert("RGBA")  # what ships: the night takes the encoded alpha
    night = rallumer(day, ancre=ANCHOR)
    night.save(f"{SPRITE}.nuit.webp", "WEBP", quality=90, method=6)
    assert Image.open(f"{SPRITE}.nuit.webp").getchannel("A").tobytes() == day.getchannel("A").tobytes(), "night alpha"
    print(json.dumps({"applied": f"worksite_a{attempt}_c{i}", "probe_total": spent()}))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if args[0] == "worksite":
        worksite(int(args[1]), "--dry" in sys.argv)
    elif args[0] == "cut":
        cut(int(args[1]))
    elif args[0] == "apply":
        apply(int(args[1]), int(args[2]))
