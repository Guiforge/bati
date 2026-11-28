"""G8L-16: the campfire's mythic stage repainted by Klein as a great bonfire (the old painting read as an orange tornado).

    python3 -I campfire.py paint <attempt>        # 3 candidates, through iso_loop's guard, probe g8l_16
    python3 -I campfire.py sheet <attempt>        # <cache>/campfire_sheet_a<attempt>.png, candidates keyed on the old canvas
    python3 -I campfire.py pick <attempt> <c>     # mythic.jour.webp keyed from the candidate, mythic.nuit.webp by relight

Image 1 is the shipped mythic day sprite on a flat studio green, sent at 768 x 992 (mid Klein tier); the candidate is
resized back to the family canvas (896 x 1152), keyed off its green, and the night is rebuilt from it by
relight.ecrire (alpha identical to the new day), so the anchor and canvas stay the stage's.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(ROOT / "scripts" / "bld")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_16"
CACHE = I.L.WORK / "g8l-16"
DIR = ROOT / "content/village/buildings/campfire"
SIZE = (768, 992)
GREEN = (0, 180, 0)
PROMPT = ("Image 1 is a hand-painted object for a map seen from above at an angle, inked like a Belgian comic, on a "
          "flat green background. Replace the swirling fire vortex, the tall wooden frame, the chain and the pot with "
          "a great bonfire: a tall pyramid of thick split logs, burning with bright orange and yellow flames that rise "
          "about one quarter of the image high, a few sparks above, embers glowing at the base, the whole ringed by "
          "large rough grey stones. It stands exactly on the small ground plate at the bottom centre of image 1 and is "
          "no wider than that plate: about half the image width, its lowest edge at the same height as the plate's. "
          "Keep the same ground plate, the same logs and buckets lying around it, the same position, scale and "
          "camera; the upper half of the image stays flat green. Fire on wood, no swirl, no smoke column. Flat green "
          "background.")


def flat(src: pathlib.Path) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    return bg.convert("RGB")


def paint(attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    i1 = CACHE / f"bonfire_in_a{attempt}.png"
    outs = [CACHE / f"bonfire_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    flat(DIR / "mythic.jour.webp").resize(SIZE, Image.LANCZOS).save(i1)
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-16 campfire mythic a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = "g8l-16/campfire_mythic"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT, out=o, width=SIZE[0], height=SIZE[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def keyed(c: pathlib.Path) -> Image.Image:
    """The candidate on the family canvas with its green keyed out: a pixel is background when green leads red and
    blue by 40 or more; the edge is softened one pixel and the green spill pulled back to the red/blue mean."""
    rgb = Image.open(c).convert("RGB").resize(Image.open(DIR / "mythic.jour.webp").size, Image.LANCZOS)
    r, g, b = rgb.split()
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    g2 = ImageChops.darker(g, ImageChops.add(r.point(lambda v: v // 2), b.point(lambda v: v // 2)).point(lambda v: min(255, v + 20)))
    out = Image.merge("RGBA", (r, g2, b, alpha))
    # Klein paints the fire wider than asked: scale it so its plate spans the old plate (the stage's footprint), its
    # bottom on the old bottom and its centre over the old plate's centre, on an empty canvas of the same size
    old = Image.open(DIR / "mythic.jour.webp").getchannel("A")
    ob = old.getbbox()
    plate = old.crop((0, ob[3] - 190, old.width, ob[3])).getbbox()
    bb = out.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    piece = out.crop(bb)
    # a quarter wider than the old plate: a mythic fire, not smaller than the legendary one
    f = 1.25 * (plate[2] - plate[0]) / piece.width
    piece = piece.resize((round(piece.width * f), round(piece.height * f)), Image.LANCZOS)
    canvas = Image.new("RGBA", out.size, (0, 0, 0, 0))
    cx = (plate[0] + plate[2]) // 2
    canvas.alpha_composite(piece, (cx - piece.width // 2, ob[3] - piece.height))
    return canvas


def sheet(attempt: int) -> None:
    cells = [Image.open(DIR / "mythic.jour.webp").convert("RGBA")]
    cells += [keyed(CACHE / f"bonfire_a{attempt}_c{i}.png") for i in range(I.CANDIDATES)
              if (CACHE / f"bonfire_a{attempt}_c{i}.png").exists()]
    w, h = cells[0].size
    s = Image.new("RGB", (w * len(cells) // 2, h // 2), (60, 90, 50))
    for i, c in enumerate(cells):
        bg = Image.new("RGBA", c.size, (60, 90, 50, 255))
        bg.alpha_composite(c)
        s.paste(bg.convert("RGB").resize((w // 2, h // 2)), (i * w // 2, 0))
    s.save(CACHE / f"bonfire_sheet_a{attempt}.png")
    print(CACHE / f"bonfire_sheet_a{attempt}.png")


def pick(attempt: int, c: int) -> None:
    import relight as R
    day = keyed(CACHE / f"bonfire_a{attempt}_c{c}.png")
    day.save(DIR / "mythic.jour.webp", "WEBP", quality=90, method=6)
    # the night from the new day: relight's grade, emissive key and rim; no pasted panes (a new painting)
    R.ecrire(DIR / "mythic.jour.webp", DIR / "mythic.nuit.webp", comme_avant=False)
    side = CACHE / f"bonfire_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    prov_path = DIR / "provenance.json"
    prov = json.loads(prov_path.read_text())
    lic = prov["content/village/buildings/campfire/mythic.jour.webp"].get("licence")
    prov["content/village/buildings/campfire/mythic.jour.webp"] = {
        "model": "flux-3-image-klein (Black Forest Labs (direct API))",
        "derived_from": "content/village/buildings/campfire/mythic.jour.webp (the G8L-03 era fire-vortex painting)",
        "how": (f"G8L-16: repainted by Klein as a great bonfire (docs/architecture/engine/g8-look/tracks/g8l-16/"
                f"campfire.py, attempt {attempt}, candidate {c}, seed {seed}), image 1 the old painting on flat green, "
                "keyed off its green on the family canvas, re-encoded WebP q90."),
        **({"licence": lic} if lic else {}),
    }
    key_n = "content/village/buildings/campfire/mythic.nuit.webp"
    prov[key_n] = {**prov[key_n], "derived_from": "content/village/buildings/campfire/mythic.jour.webp", "how": R.RELIT}
    from integrate import ecrire_json
    ecrire_json(prov_path, dict(sorted(prov.items())))
    print("picked", attempt, c)


if __name__ == "__main__":
    cmd, rest = sys.argv[1], [int(a) for a in sys.argv[2:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    {"paint": lambda: paint(rest[0]), "sheet": lambda: sheet(rest[0]), "pick": lambda: pick(rest[0], rest[1])}[cmd]()
