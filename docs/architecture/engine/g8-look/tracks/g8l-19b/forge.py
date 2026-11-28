"""G8L-19b, A7: the mythic forge's painted smoke wisp stood frozen beside the engine's animated chimney smoke. Klein
paints the wall, beams and roof behind it on a crop; only the wisp's mask is pasted back, day and night.

    python3 -I forge.py paint <attempt>     # 3 day + 3 night candidates, through iso_loop's guard, probe g8l_19b
    python3 -I forge.py sheet <attempt>
    python3 -I forge.py pick <attempt> <day c> <night c>

Image 1 is the 320 x 320 crop CROP of the stage on flat green, sent at 768 x 768 (Klein's lowest tier).
"""
import concurrent.futures, json, pathlib, sys, time
from PIL import Image, ImageChops, ImageDraw, ImageFilter
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(pathlib.Path(__file__).parent)]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402
from villagers import replace_entry  # noqa: E402

PROBE = "g8l_19b"
CACHE = I.L.WORK / "g8l-19b"
DIR = ROOT / "content/village/buildings/forge"
CROP = (440, 520, 760, 840)
SIZE = (768, 768)
GREEN = (0, 180, 0)
# the wisp, in stage art px: from the forge mouth up past the roof's edge
WISP = [(500, 775), (560, 750), (604, 705), (630, 655), (655, 600), (655, 570), (598, 570), (566, 610), (538, 655),
        (512, 705), (488, 752)]
PROMPT = ("Image 1 is a detail of a hand-painted stone house, inked like a Belgian comic, on a flat green background. A "
          "thin wisp of pale grey smoke rises in the middle of it, from the lower left of the centre up past the edge "
          "of the roof. Remove that smoke wisp completely. Where it was, continue exactly what is behind it: the dark "
          "stone wall, the timber beams, the slate roof and the green background past the roof's edge. Keep everything "
          "else exactly as it is: the same windows, the same light, the same ink line, the same colours.")


def on_green(light: str) -> Image.Image:
    im = Image.open(DIR / f"mythic.{light}.webp").convert("RGBA").crop(CROP)
    bg = Image.new("RGBA", im.size, GREEN + (255,))
    bg.alpha_composite(im)
    return bg.convert("RGB").resize(SIZE, Image.LANCZOS)


def paint(attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    jobs = []
    for light in ("jour", "nuit"):
        i1 = CACHE / f"forge_{light}_in_a{attempt}.png"
        on_green(light).save(i1)
        jobs += [(light, i1, CACHE / f"forge_{light}_a{attempt}_c{i}.png", i) for i in range(I.CANDIDATES)]
    if any(o.exists() for _, _, o, _ in jobs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(jobs), max(I.RESERVE["klein"], each), f"g8l-19b forge smoke a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            fs = [pool.submit(flux.generate, slug=f"g8l-19b/forge_{light}", prompt=PROMPT, out=o, width=SIZE[0],
                              height=SIZE[1], attempts=1, seed=flux.seed_for(f"g8l-19b/forge_{light}") + 100 * attempt + i,
                              references=(i1,), submitted_log=responses, endpoint=I.KLEIN) for light, i1, o, i in jobs]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for _, _, o, _ in jobs), "cost": entry["cost"]}))


def mended(light: str, c: pathlib.Path) -> Image.Image:
    """The stage with the candidate pasted inside the wisp's feathered mask; past the roof the green keys to clear."""
    old = Image.open(DIR / f"mythic.{light}.webp").convert("RGBA")
    w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
    rgb = Image.open(c).convert("RGB").resize((w, h), Image.LANCZOS)
    r, g, b = rgb.split()
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
    piece = Image.merge("RGBA", (r, g, b, alpha))
    full = old.copy()
    full.paste(Image.new("RGBA", (w, h), (0, 0, 0, 0)), CROP[:2])
    full.alpha_composite(piece, CROP[:2])
    mask = Image.new("L", old.size, 0)
    ImageDraw.Draw(mask).polygon(WISP, fill=255)
    mask = mask.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(4))
    return Image.composite(full, old, mask)


def sheet(attempt: int) -> None:
    rows = []
    for light in ("jour", "nuit"):
        cells = [Image.open(DIR / f"mythic.{light}.webp").convert("RGBA")]
        cells += [mended(light, CACHE / f"forge_{light}_a{attempt}_c{i}.png") for i in range(I.CANDIDATES)
                  if (CACHE / f"forge_{light}_a{attempt}_c{i}.png").exists()]
        rows.append([x.crop(CROP) for x in cells])
    w, h = CROP[2] - CROP[0], CROP[3] - CROP[1]
    s = Image.new("RGB", (w * 4, h * 2), (255, 0, 255))
    for j, cells in enumerate(rows):
        for i, x in enumerate(cells):
            bg = Image.new("RGBA", x.size, (255, 0, 255, 255))
            bg.alpha_composite(x)
            s.paste(bg.convert("RGB"), (i * w, j * h))
    s.save(CACHE / f"forge_sheet_a{attempt}.png")
    print(CACHE / f"forge_sheet_a{attempt}.png")


def pick(attempt: int, day: int, night: int) -> None:
    prov_path = ROOT / "content/village/buildings/forge/provenance.json"
    prov = prov_path.read_text()
    for light, c in (("jour", day), ("nuit", night)):
        mended(light, CACHE / f"forge_{light}_a{attempt}_c{c}.png").save(DIR / f"mythic.{light}.webp", "WEBP",
                                                                           quality=90, method=6)
        key = f"content/village/buildings/forge/mythic.{light}.webp"
        entry = json.loads(prov)[key]
        entry["how"] += (f" G8L-19b A7: the painted smoke wisp removed by Klein inside a feathered mask "
                           f"(docs/architecture/engine/g8-look/tracks/g8l-19b/forge.py, attempt {attempt}, candidate {c}, "
                           f"{time.strftime('%Y-%m-%d')}); the rest of the painting untouched")
        prov = replace_entry(prov, key, entry)
    prov_path.write_text(prov)
    print("picked", attempt, day, night)


if __name__ == "__main__":
    cmd, rest = sys.argv[1], [int(a) for a in sys.argv[2:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    {"paint": lambda: paint(rest[0]), "sheet": lambda: sheet(rest[0]), "pick": lambda: pick(*rest)}[cmd]()
