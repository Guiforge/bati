"""G8L-19c: the painted effect sheets (smoke puffs, flame tongues), Klein text to image on black, keyed by luminance.

    python3 -I fx.py paint <attempt>      # 3 candidates per sheet, through iso_loop's guard, probe g8l_19c
    python3 -I fx.py sheet <attempt>      # a contact sheet of the candidates, keyed, on grey and on dark
    python3 -I fx.py pick <attempt> <smoke c> <flame c>

Each sheet is one image of 4 x 2 cells (so the cells are alike), cut into 8 cells; alpha is the luminance against the
black ground, the colour is brought to full value so the app's tint and opacity do the rest.
"""
import concurrent.futures, json, pathlib, sys, time
from PIL import Image, ImageFilter, ImageOps
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_19c"
CACHE = I.L.WORK / "g8l-19c"
OUT = ROOT / "assets/images/village/iso/effects"
SIZE = (1024, 512)  # 4 x 2 cells of 256: Klein's first tier
STYLE = ("Hand-painted with soft gouache brushwork, the look of a dark-fantasy Belgian comic, no ink outline, "
         "plain flat pure black background, nothing else in the image, no text, no frame, no border.")
PROMPTS = {
    "smoke": ("A study sheet of eight separate soft puffs of pale grey wood smoke on a pure black background, laid out "
              "in two rows of four, evenly spaced, each puff alone in its own square with black all around it. Each "
              "puff is a loose rounded cloud of curling smoke with soft wispy edges, a brighter centre and thin "
              "trailing curls, every puff a different shape, from a small young puff to a large thinning one that "
              "breaks into wisps. " + STYLE),
    "flame": ("A study sheet of eight separate small fire flames on a pure black background, laid out in two rows of "
              "four, evenly spaced, each flame alone in its own square with black all around it, every flame standing "
              "on the bottom of its square. Each flame is a tall flickering tongue of fire, bright pale yellow at the "
              "base, orange in the middle, deep red tips curling and splitting at the top, every flame a slightly "
              "different pose as if they were frames of one flame flickering. " + STYLE),
}


def paint(attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    jobs = [(k, CACHE / f"{k}_a{attempt}_c{i}.png", i) for k in PROMPTS for i in range(I.CANDIDATES)]
    if any(o.exists() for _, o, _ in jobs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(jobs), max(I.RESERVE["klein"], each), f"g8l-19c fx sheets a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            fs = [pool.submit(flux.generate, slug=f"g8l-19c/{k}", prompt=PROMPTS[k], out=o, width=SIZE[0],
                              height=SIZE[1], attempts=1, seed=flux.seed_for(f"g8l-19c/{k}") + 100 * attempt + i,
                              submitted_log=responses, endpoint=I.KLEIN) for k, o, i in jobs]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for _, o, _ in jobs), "cost": entry["cost"]}))


def keyed(path: pathlib.Path, kind: str) -> Image.Image:
    """Luminance to alpha: black is clear. Smoke keeps a neutral pale grey (the app tints it); a flame keeps its hue,
    each pixel brought up to full value so the alpha alone carries the falloff."""
    rgb = Image.open(path).convert("RGB")
    lum = ImageOps.grayscale(rgb)
    # the black ground is never perfectly 0: a floor, then a gentle curve
    alpha = lum.point(lambda v: 0 if v < 14 else min(255, round((v - 14) * 255 / 200)))
    if kind == "smoke":
        alpha = alpha.filter(ImageFilter.GaussianBlur(0.8))
        grey = lum.point(lambda v: min(255, 150 + v // 2))
        out = Image.merge("RGBA", (grey, grey, grey, alpha))
    else:
        full = Image.new("RGB", rgb.size)
        full.putdata([(r * 255 // m, g * 255 // m, b * 255 // m)
                      for r, g, b in rgb.get_flattened_data() for m in (max(r, g, b, 1),)])
        out = Image.merge("RGBA", (*full.split(), alpha))
    return out


def cells(img: Image.Image) -> list[Image.Image]:
    """The eight drawings, found by the gaps in the alpha (Klein does not keep a strict grid): two rows split at the
    emptiest line near the middle, then each row split at its empty columns; each drawing is cut square round its box."""
    a = img.getchannel("A").point(lambda v: 255 if v > 40 else 0)
    w, h = img.size
    rows_ink = [sum(a.crop((0, y, w, y + 1)).get_flattened_data()) for y in range(h)]
    mid = min(range(h // 3, 2 * h // 3), key=lambda y: rows_ink[y])
    out = []
    for y0, y1 in ((0, mid), (mid, h)):
        band = a.crop((0, y0, w, y1))
        cols = [sum(band.crop((x, 0, x + 1, y1 - y0)).get_flattened_data()) for x in range(w)]
        runs, x = [], 0
        while x < w:
            if cols[x]:
                x0 = x
                while x < w and cols[x]:
                    x += 1
                runs.append((x0, x))
            x += 1
        runs = sorted(sorted(runs, key=lambda r: r[0] - r[1])[:4])
        for x0, x1 in runs:
            bx = band.crop((x0, 0, x1, y1 - y0)).getbbox() or (0, 0, x1 - x0, y1 - y0)
            cx, cy = x0 + (bx[0] + bx[2]) / 2, y0 + (bx[1] + bx[3]) / 2
            side = max(x1 - x0, bx[3] - bx[1]) * 1.1
            out.append(img.crop((round(cx - side / 2), round(cy - side / 2), round(cx + side / 2), round(cy + side / 2))))
    return out


def sheet(attempt: int) -> None:
    rows = []
    for k in PROMPTS:
        for i in range(I.CANDIDATES):
            p = CACHE / f"{k}_a{attempt}_c{i}.png"
            if not p.exists():
                continue
            im = keyed(p, k)
            for bg in ((60, 64, 56, 255), (18, 22, 34, 255)):
                b = Image.new("RGBA", im.size, bg)
                b.alpha_composite(im)
                rows.append(b.convert("RGB"))
    s = Image.new("RGB", (SIZE[0], SIZE[1] * len(rows)))
    for j, r in enumerate(rows):
        s.paste(r, (0, j * SIZE[1]))
    s = s.resize((s.width // 2, s.height // 2), Image.LANCZOS)
    s.save(CACHE / f"fx_sheet_a{attempt}.png")
    print(CACHE / f"fx_sheet_a{attempt}.png")


def pick(attempt: int, smoke: int, flame: int) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for k, c in (("smoke", smoke), ("flame", flame)):
        im = keyed(CACHE / f"{k}_a{attempt}_c{c}.png", k)
        # each cell trimmed to a common square around its content's centre, 128 px: small to decode, 8 frames
        out = Image.new("RGBA", (128 * 4, 128 * 2))
        cs = cells(im)
        if k == "smoke":
            # cell 6 of the picked smoke closes into a ring (the judge's "rings"): its place takes cell 2 mirrored
            cs[6] = ImageOps.mirror(cs[2])
        if len(cs) != 8:
            sys.exit(f"{k}: {len(cs)} drawings found, 8 expected")
        for n, cell in enumerate(cs):
            cell = cell.resize((128, 128), Image.LANCZOS)
            out.alpha_composite(cell, ((n % 4) * 128, (n // 4) * 128))
        out.save(OUT / f"{k}_sheet.webp", "WEBP", quality=88, method=6)
        print(OUT / f"{k}_sheet.webp", f"attempt {attempt} candidate {c}", time.strftime("%Y-%m-%d"))


# The three smokes graded from the one painted sheet: wood (warm grey), forge (charcoal), night (cold pale, warm from
# below, each cell's lower half lit by the fire under it). Light value of the painting scales the tint: shading kept.
TINTS = {"smoke_wood": ((196, 190, 180), None), "smoke_forge": ((92, 86, 84), None),
         "smoke_night": ((120, 124, 140), (232, 150, 86))}


def tints() -> None:
    src = Image.open(OUT / "smoke_sheet.webp").convert("RGBA")
    lum = src.getchannel("R")
    for name, (top, warm) in TINTS.items():
        bands = []
        for i, c in enumerate(top):
            # the painting's grey runs 150 to 255: its shading maps to 0.7 to 1 of the tint
            bands.append(lum.point(lambda v, c=c: round(c * (0.7 + 0.3 * max(0, v - 150) / 105))))
        out = Image.merge("RGBA", (*bands, src.getchannel("A")))
        if warm:
            # a vertical ramp inside each 128 cell: warm at the bottom, none above its middle
            ramp = Image.new("L", (1, 128))
            ramp.putdata([max(0, round(255 * (y - 56) / 72)) if y > 56 else 0 for y in range(128)])
            ramp = ramp.resize((src.width, 128)).crop((0, 0, src.width, 128))
            mask = Image.new("L", src.size)
            for y in range(0, src.height, 128):
                mask.paste(ramp, (0, y))
            glow = Image.merge("RGBA", (*[lum.point(lambda v, c=c: round(c * (0.7 + 0.3 * max(0, v - 150) / 105)))
                                          for c in warm], src.getchannel("A")))
            out = Image.composite(glow, out, mask.point(lambda v: v * 0.8))
        out.save(OUT / f"{name}.webp", "WEBP", quality=88, method=6)
        print(OUT / f"{name}.webp")


if __name__ == "__main__":
    cmd, rest = sys.argv[1], [int(a) for a in sys.argv[2:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    {"tints": tints, "paint": lambda: paint(rest[0]), "sheet": lambda: sheet(rest[0]), "pick": lambda: pick(*rest)}[cmd]()
