"""G8L-48: the monument's paved yard, a Klein paint-over in context (G8L-15c's pipeline for one building).

    python3 -I yard.py gen <attempt>            # 3 candidates, probe g8l_48, 0.30 $ cap in all
    python3 -I yard.py sheet <attempt>          # <cache>/sheet_a<attempt>.png
    python3 -I yard.py pick <attempt> <c>       # content/village/paint/yards/monument.webp, yards.json, provenance

Inputs from yard-input.ts.txt (~/.cache/bati-art-loop/iso/g8l-48/inputs): the level 12 day ground of the monument's
skirt box at 4 px per dp and the yard mask (the plinth's cell, a margin, a walk east to the gate road at x = 12).
Klein sees a crop round the mask (context on every side) with the yard tinted; the pick is cut under the feathered
mask only, so the ground around stays the engine's (and G8L-47's repaint shows through once it lands).
"""
import concurrent.futures, json, pathlib, subprocess, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE, CAP = "g8l_48", 0.30
CACHE = I.L.WORK / "g8l-48"
IN = CACHE / "inputs"
SPEND = CACHE / "spend.jsonl"
OUT = ROOT / "content/village/paint/yards"
PAD = 150  # px of ground round the mask's box in Klein's crop
TEXT = ("Image 1 is a small piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: grass, "
        "a dirt road and a flat pale grey patch. Paint the pale patch as the paved forecourt at the foot of a great "
        "bronze statue: worn pale grey flagstones laid in a square around the plinth's place, with a narrow paved walk "
        "of the same flagstones running from it to the dirt road, mossy joints, a few cracked stones, grass growing "
        "over its ragged edge so it melts into the meadow. It lies flat on the ground and spans about {frac:.0%} of the "
        "image width; no statue, no building, no wall, nothing taller than a stone. Muted colours, low contrast, close "
        "to the grass, drawn with the same fine dark ink marks. Keep everything outside the patch exactly as it is: the "
        "same grass, road, stones and colours, the same camera and framing.")


def raw(name: str, mode: str) -> Image.Image:
    b = (IN / name).read_bytes()
    w, h = int.from_bytes(b[0:4], "big"), int.from_bytes(b[4:8], "big")
    return Image.frombytes(mode, (w, h), b[8:])


def crop_box() -> tuple[int, int, int, int]:
    m = raw("monument.mask.gray", "L")
    x0, y0, x1, y1 = m.point(lambda v: 255 if v > 8 else 0).getbbox()
    return max(0, x0 - PAD), max(0, y0 - PAD), min(m.width, x1 + PAD), min(m.height, y1 + PAD)


def spent() -> float:
    return sum(json.loads(l)["cost"] for l in SPEND.read_text().splitlines()) if SPEND.exists() else 0.0


def gen(attempt: int) -> None:
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    box = crop_box()
    hint = Image.open(IN / "monument.hint.png").convert("RGB").crop(box)
    f = (0.97 * 768 * 768 / (hint.width * hint.height)) ** 0.5  # under Klein's first tier (G8L-15c's lesson)
    size = (int(hint.width * f / 16) * 16, int(hint.height * f / 16) * 16)
    i1 = CACHE / f"in_monument_a{attempt}.png"
    outs = [CACHE / f"monument_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*size)
    if spent() + len(outs) * max(I.RESERVE["klein"], each) > CAP:
        sys.exit(f"cap: {spent():.3f} spent of {CAP}")
    hint.resize(size, Image.LANCZOS).save(i1)
    m = raw("monument.mask.gray", "L").crop(box).point(lambda v: 255 if v > 128 else 0).getbbox()
    text = TEXT.format(frac=(m[2] - m[0]) / hint.width)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-48 monument yard a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = "g8l-48/monument_yard"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=text, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
        with SPEND.open("a") as fh:
            fh.write(json.dumps({"attempt": attempt, "cost": entry["cost"]}) + "\n")
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"attempt": attempt, "cost": entry["cost"], "spent": round(spent(), 4), "size": size}))


def yard(attempt: int, c: int, night: bool = False) -> Image.Image:
    """The candidate back on the whole box, kept under the mask only (straight alpha)."""
    g = raw("monument.ground.rgba", "RGBA")
    m = raw("monument.mask.gray", "L")
    box = crop_box()
    cand = Image.open(CACHE / f"monument_a{attempt}_c{c}.png").convert("RGB").resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS)
    full = g.convert("RGB")
    full.paste(cand, box[:2])
    out = full.convert("RGBA")
    out.putalpha(m)
    return out


def sheet(attempt: int) -> None:
    g = raw("monument.ground.rgba", "RGBA")
    box = crop_box()
    cells = [Image.open(IN / "monument.hint.png").convert("RGB").crop(box)]
    for c in range(I.CANDIDATES):
        if (CACHE / f"monument_a{attempt}_c{c}.png").exists():
            bg = g.copy()
            bg.alpha_composite(yard(attempt, c))
            cells.append(bg.convert("RGB").crop(box))
    W, H = cells[0].size
    s = Image.new("RGB", (W * 2, H * 2), "black")
    for i, c in enumerate(cells):
        s.paste(c, ((i % 2) * W, (i // 2) * H))
    s.save(CACHE / f"sheet_a{attempt}.png")
    print(CACHE / f"sheet_a{attempt}.png")


def pick(attempt: int, c: int) -> None:
    y = yard(attempt, c)
    y.save(OUT / "monument.webp", "WEBP", quality=90, method=6)
    meta = json.loads((IN / "boxes.json").read_text())["monument"]
    yp = OUT / "yards.json"
    yards = json.loads(yp.read_text())
    yards["monument"] = {"box": meta["box"], "corner": meta["footprint"]["corner"], "source": "monument.webp"}
    yp.write_text(json.dumps(dict(sorted(yards.items())), indent=2) + "\n")
    side_p = CACHE / f"monument_a{attempt}_c{c}.json"
    side = json.loads(side_p.read_text()) if side_p.exists() else {}
    pp = OUT / "provenance.json"
    prov = json.loads(pp.read_text())
    prov["content/village/paint/yards/monument.webp"] = {
        "provider": "Black Forest Labs (direct API)",
        "model": "flux-3-image-klein",
        "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
        "derived_from": "the level 12 day ground raster of the monument's skirt box (tools/engine/generate-ground-raster.ts)",
        "how": (f"G8L-48: a Klein paint-over of the monument's paved yard in context (docs/architecture/engine/g8-look/"
                f"tracks/g8l-48/yard.py, attempt {attempt}, candidate {c}, seed {side.get('seed', '?')}), cut under the "
                "feathered yard mask of yard-input.ts.txt; the ground around is not kept"),
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(yp), str(pp)], capture_output=True)
    print("cut monument", attempt, c)


if __name__ == "__main__":
    cmd, *a = sys.argv[1:]
    {"gen": lambda: gen(int(a[0])), "sheet": lambda: sheet(int(a[0])), "pick": lambda: pick(int(a[0]), int(a[1]))}[cmd]()
