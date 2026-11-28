"""G8L-20: earned buildings that read as their trade and as trophies at the ranks a player holds.

    python3 trophy.py paint <building> <stage> <attempt>   # 3 Klein candidates through iso_loop's guard, probe g8l_20
    python3 trophy.py sheet <building> <stage> <attempt>   # before + keyed candidates + masked results, on magenta
    python3 trophy.py pick <building> <stage> <attempt> <c> # day sprite = original outside the change mask, candidate in it; night rebuilt

Image 1 is the shipped day sprite on flat studio green, sent just under the 768 x 768 Klein tier (aspect kept, sides
multiples of 16). Each try starts from the shipped original (never a chain). The candidate is resized back to the
family canvas and keyed off its green; only where it differs from the original (a mask from the difference, opened so
repaint drift drops out, then grown and feathered) does it replace the original. Alpha only grows; in the bottom fifth of the original
silhouette the alpha cannot grow, so the plate, footprint and anchor stay. The night is rebuilt from the new day by
relight (grade, emissive key, rim, window bloom), with the shipped night kept under the lit-window discs.
"""
import concurrent.futures, json, math, pathlib, sys
from PIL import Image, ImageChops, ImageFilter
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_20"
CACHE = I.L.WORK / "g8l-20"
BLD = ROOT / "content/village/buildings"
GREEN = (0, 180, 0)
HEAD = ("Image 1 is a hand-painted building for a map seen from above at an angle, inked like a Belgian comic, matte, "
        "on a flat green background. Keep the whole building, its roof, walls, ground plate, camera, scale and position "
        "exactly as they are, and add only what follows, painted in the same ink and colours. ")
MARK = ("At the front corner of the plate stands a tall straight wooden pole, about one third of the image high, flying a "
        "long swallow-tailed crimson pennant with a narrow gold border, hanging and gently curling in the wind. ")
TAIL = ("Chimney tops stay clean and open, with clear flat green air above every roof. Everything stays inside the "
        "image, the background stays flat green.")
ADD = {
    ("heroes_hall", "grand"): (
        "Across the front gable hangs a long crimson cloth banner with a gold border, about one fifth of the image high. "
        "The front door becomes a broad double door of dark planks with iron bands, framed by two thick carved wooden "
        "posts topped with carved dragon heads. Two round painted wooden shields, crimson and gold, hang on the front "
        "wall either side of the door. "),
    ("barn", "grand"): (
        "High in the front gable, a square open hay-loft door with a wooden beam and a hanging pulley rope above it, "
        "golden hay spilling out of the opening. Against the side wall, a tall stack of golden hay bales and grain sacks. "),
    ("armory", "grand"): (
        "On the front wall hang four round painted shields, crimson and gold, in a row, with two crossed long swords "
        "above the door. In front of the building stands a wooden weapon rack, about one fifth of the image wide, full "
        "of upright spears and axes with bright steel heads. "),
    ("forge", "grand"): (
        "The open hearth burns with a big bright orange and yellow fire filling its arch, and warm orange light spills "
        "out over the floor and the anvil in front. Above "
        "the open front hangs, from a short iron bracket, a wooden sign board with a painted black anvil on it. "),
    ("forge", "legendary"): (
        "Over the front, from an iron bracket, hangs a wooden sign board with a painted black anvil and hammer, about one "
        "eighth of the image wide. The hearth openings glow bright orange and yellow. "),
    ("training_dummy", "grand"): (
        "In the fenced yard, three upright straw-and-sack training dummies on wooden posts, each with a dented iron helm "
        "and a round wooden shield, and a white chalk ring marked on the trodden sand around them. "),
    ("training_dummy", "legendary"): (
        "On the open ground floor, two more straw-and-sack training dummies on posts, each with a dented iron helm and a "
        "round wooden shield, and a white chalk ring marked on the sand of the yard. A rack of wooden practice swords "
        "leans on the front post. "),
    ("farm", "grand"): (
        "Against the front wall lean a pitchfork, a scythe and a rake; beside the door stand a wooden barrel, stacked "
        "grain sacks and a small wooden cart heaped with orange pumpkins and golden wheat sheaves. "),
    ("farm", "legendary"): (
        "Against the front wall lean a pitchfork, a scythe and a rake; beside the door a small wooden cart heaped with "
        "orange pumpkins and golden wheat sheaves, and a stack of grain sacks. "),
    ("champion_arena", "solid"): (
        "Inside the ring of posts, the trodden ground is raked sand with a white chalk circle; against the posts stand a "
        "wooden rack of practice swords and spears and two round wooden shields painted crimson and gold. "),
}


def size_for(w: int, h: int) -> tuple[int, int]:
    f = math.sqrt(588000 / (w * h))
    return (int(w * f) // 16 * 16, int(h * f) // 16 * 16)


def flat(src: pathlib.Path) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    return bg.convert("RGB")


def orig_path(b: str, s: str) -> pathlib.Path:
    """The shipped original, copied once to the cache so a pick never becomes the next try's input."""
    keep = CACHE / f"{b}_{s}_orig.webp"
    if not keep.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        keep.write_bytes((BLD / b / f"{s}.jour.webp").read_bytes())
        n = BLD / b / f"{s}.nuit.webp"
        (CACHE / f"{b}_{s}_orig.nuit.webp").write_bytes(n.read_bytes())
    return keep


def paint(b: str, s: str, attempt: int, extra: str = "") -> None:
    src = orig_path(b, s)
    size = size_for(*Image.open(src).size)
    assert size[0] * size[1] <= 768 * 768, size
    i1 = CACHE / f"{b}_{s}_in.png"
    outs = [CACHE / f"{b}_{s}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    flat(src).resize(size, Image.LANCZOS).save(i1)
    prompt = HEAD + ADD[(b, s)] + MARK + extra + TAIL
    (CACHE / f"{b}_{s}_a{attempt}.prompt.txt").write_text(prompt)
    each = I.klein_price(*size)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-20 {b} {s} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-20/{b}_{s}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=prompt, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def keyed(c: pathlib.Path, size: tuple[int, int]) -> Image.Image:
    """Green leads red and blue by 40 or more: background; edge softened, green spill pulled back."""
    rgb = Image.open(c).convert("RGB").resize(size, Image.LANCZOS)
    r, g, b = rgb.split()
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    g2 = ImageChops.darker(g, ImageChops.add(r.point(lambda v: v // 2), b.point(lambda v: v // 2)).point(lambda v: min(255, v + 20)))
    return Image.merge("RGBA", (r, g2, b, alpha))


def plate(a: Image.Image) -> tuple[int, int, int]:
    """Left, right and bottom of the ground plate: the silhouette opened so poles and stray strokes drop out, measured
    on its lowest third (pennants and signs stand higher)."""
    a = a.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MinFilter(21)).filter(ImageFilter.MaxFilter(21))
    bb = a.getbbox()
    lo = a.crop((0, bb[3] - (bb[3] - bb[1]) // 3, a.width, bb[3])).getbbox()
    return lo[0], lo[2], bb[3]


def aligned(cand: Image.Image, orig: Image.Image) -> Image.Image:
    """Klein reframes (zooms, shifts): the candidate scaled and moved so its plate lies on the original's, then refined
    by the smallest difference over the original's silhouette (1/4 scale grid, +-3 % and +-12 px)."""
    ol, or_, ob = plate(orig.getchannel("A"))
    cl, cr, cb = plate(cand.getchannel("A"))
    f0 = (or_ - ol) / (cr - cl)
    best = None
    q = 4
    small_o = orig.resize((orig.width // q, orig.height // q))
    ref = small_o.convert("L"); m = small_o.getchannel("A").point(lambda v: 255 if v > 200 else 0)
    def place(f, dx, dy, im=cand, size=orig.size, k=1):
        w, h = round(im.width * f / k), round(im.height * f / k)
        pc = im.resize((w, h), Image.BILINEAR if k > 1 else Image.LANCZOS)
        x = round(((ol + or_) / 2 - (cl + cr) / 2 * f + dx) / k); y = round((ob - cb * f + dy) / k)
        cv = Image.new("RGBA", (size[0] // k, size[1] // k), (0, 0, 0, 0)); cv.alpha_composite(pc, (x, y)) if x >= 0 and y >= 0 else cv.paste(pc, (x, y))
        return cv
    for df in [i / 100 for i in range(-3, 4)]:
        for dx in range(-12, 13, 4):
            for dy in range(-12, 13, 4):
                cv = place(f0 * (1 + df), dx, dy, k=q)
                bg = Image.new("RGB", cv.size, GREEN); bg.paste(cv, (0, 0), cv)
                d = ImageChops.difference(bg.convert("L"), ref)
                from PIL import ImageStat
                e = ImageStat.Stat(d, m).mean[0]
                if best is None or e < best[0]:
                    best = (e, f0 * (1 + df), dx, dy)
    return place(best[1], best[2], best[3])


def masked(b: str, s: str, attempt: int, c: int) -> tuple[Image.Image, Image.Image]:
    orig = Image.open(orig_path(b, s)).convert("RGBA")
    raw = Image.open(CACHE / f"{b}_{s}_a{attempt}_c{c}.png")
    cand = aligned(keyed(CACHE / f"{b}_{s}_a{attempt}_c{c}.png", raw.size), orig)
    # compare on green so a silhouette change counts as a change
    def on_green(im):
        bg = Image.new("RGBA", im.size, GREEN + (255,)); bg.alpha_composite(im); return bg.convert("RGB")
    d = ImageChops.difference(on_green(orig).filter(ImageFilter.GaussianBlur(2)),
                              on_green(cand).filter(ImageFilter.GaussianBlur(2)))
    d = ImageChops.lighter(ImageChops.lighter(*d.split()[:2]), d.split()[2])  # the largest channel difference
    m = d.point(lambda v: 255 if v > 45 else 0)
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))  # open: drift specks out, poles kept
    m = m.filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.MinFilter(13))  # close and grow a little
    m = m.filter(ImageFilter.GaussianBlur(3))
    out = Image.composite(cand, orig, ImageChops.multiply(m, cand.getchannel("A")))  # no keyed-out green over old paint
    # alpha only grows (an addition never eats the old silhouette), and never in the plate's band: the bottom fifth
    a = ImageChops.lighter(orig.getchannel("A"), ImageChops.multiply(cand.getchannel("A"), m))
    bb = orig.getchannel("A").getbbox()
    cut = bb[3] - (bb[3] - bb[1]) // 5
    a.paste(orig.getchannel("A").crop((0, cut, a.width, a.height)), (0, cut))
    out.putalpha(a)
    return out, m


def sheet(b: str, s: str, attempt: int) -> None:
    orig = Image.open(orig_path(b, s)).convert("RGBA")
    cells = [orig]
    for c in range(I.CANDIDATES):
        if (CACHE / f"{b}_{s}_a{attempt}_c{c}.png").exists():
            cells.append(masked(b, s, attempt, c)[0])
    w, h = orig.size
    sh = Image.new("RGB", (w * len(cells) // 2, h // 2), (255, 0, 255))
    for i, im in enumerate(cells):
        sh.paste(im.resize((w // 2, h // 2)), (i * w // 2, 0), im.resize((w // 2, h // 2)))
    p = CACHE / f"{b}_{s}_sheet_a{attempt}.png"
    sh.save(p)
    print(p)


def pick(b: str, s: str, attempt: int, c: int) -> None:
    import relight as R
    day, _ = masked(b, s, attempt, c)
    jour, nuit = BLD / b / f"{s}.jour.webp", BLD / b / f"{s}.nuit.webp"
    day.save(jour, "WEBP", quality=90, method=6)
    # the night from the new day; the shipped night's lit panes are kept under their discs (the windows did not move)
    old_n = Image.open(CACHE / f"{b}_{s}_orig.nuit.webp").convert("RGBA")
    nuit.write_bytes((CACHE / f"{b}_{s}_orig.nuit.webp").read_bytes())
    R.ecrire(jour, nuit, comme_avant=False)
    _, ouv = R.stade_de(nuit)
    if ouv:
        out = Image.open(nuit).convert("RGBA")
        out = Image.composite(old_n, out, R.disques(out.size, ouv))
        out = R.fenetres(out, ouv)
        out.putalpha(Image.open(jour).getchannel("A"))
        out.save(nuit, "WEBP", quality=90, method=6)
    assert Image.open(nuit).getchannel("A").tobytes() == Image.open(jour).getchannel("A").tobytes(), "night alpha"
    side = CACHE / f"{b}_{s}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    rel = f"content/village/buildings/{b}/{s}"
    prov_path = BLD / b / "provenance.json"
    prov = json.loads(prov_path.read_text())
    old = prov[f"{rel}.jour.webp"]
    prov[f"{rel}.jour.webp"] = {**old, "how": old.get("how", "").split(" G8L-20:")[0] + (  # a re-pick replaces it
        f" G8L-20: trade signs and the earned pennant added by flux-3-image-klein (docs/architecture/engine/g8-look/"
        f"tracks/g8l-20/trophy.py, attempt {attempt}, candidate {c}, seed {seed}), pasted over the shipped painting only "
        "under its change mask; the plate's alpha cannot grow.")}
    kn = f"{rel}.nuit.webp"
    prov[kn] = {**prov[kn], "how": R.RELIT + " G8L-20: rebuilt from the new day, the shipped lit panes kept under their"
                " discs and bloomed (relight.fenetres); alpha identical to the day."}
    from integrate import ecrire_json
    ecrire_json(prov_path, dict(sorted(prov.items())))
    print("picked", b, s, attempt, c)


if __name__ == "__main__":
    cmd, b, s, *rest = sys.argv[1:]
    n = [int(x) for x in rest]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    {"paint": lambda: paint(b, s, n[0]), "sheet": lambda: sheet(b, s, n[0]), "pick": lambda: pick(b, s, n[0], n[1])}[cmd]()
