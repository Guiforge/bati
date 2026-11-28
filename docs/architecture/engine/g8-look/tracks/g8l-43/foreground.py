"""G8L-43: the bottom of the screen at levels 1 and 3 as a painted foreground (defect 5, the composition judge's dead
band): below the island the terrain tile is flat khaki with dark tree masses that the day veil and the scrim turn to
smoky ghosts. A ground dressing per level covers it, painted in context by Klein from the scene render (g8l-30's
method: the band tinted flat in the hint, the rest of the scene kept, then the cut mapped back to the ground raster's
colours by a per-channel linear fit over the island's own pixels). The ground raster ends at y 518 dp, so the mask
fades out before it.

    # inputs, from the repo root (box.ts and ground.ts copied in from their .ts.txt):
    npx tsx <here>/box.ts <level> day <x> <y> <w> <h> 4 <cache>/fg<level>.render.png
    npx tsx <here>/ground.ts <level> day <x> <y> <w> <h> <cache>/fg<level>.ground.png
    uv run --no-project --with numpy --with pillow --with scipy python -I foreground.py hint <level>
    python3 -I foreground.py paint <level> <attempt>            # Klein, 3 candidates, probe g8l_43
    uv run ... python -I foreground.py cut <level> <attempt> <c>  # content/village/paint/ground/fg-lNN.webp + json
"""
import concurrent.futures, json, pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-43"
K = 4
BOXES = {1: (-180, 330, 300, 180), 3: (-180, 320, 410, 198)}  # map dp: x, y, w, h; y + h <= 518, the raster's end
TINT = (104, 100, 70)
VALUE = 0.86  # round 2: the fitted paint read pale (a ghost tree, a pale field corner); a foreground sits darker
PROMPT = (
    "Image 1 is a piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: a grassy village "
    "edge at the top and a flat muted olive area below it. Paint the flat olive area as the countryside just below the "
    "village: mostly an open sunlit meadow of tall grass in warm olive and ochre, a low thin hedgerow of small "
    "bushes running across it, two or three small round bushes and one small leafy tree whose soft shadows fall to "
    "the right, a narrow worn footpath trailing down from the village, small patches of wildflowers, and along the "
    "bottom edge the corner of a ploughed field with furrows. Light and calm, no dark masses, no forest. Hand-painted with visible brush strokes and the same fine dark ink marks as the grass above. No building, "
    "no people, no water, no fence, no road. Keep everything above the olive area exactly as it is: the same grass, "
    "stones, buildings and colours, the same camera and framing.")


def mask(level: int):
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    g = np.asarray(Image.open(CACHE / f"fg{level}.ground.png").convert("RGBA"), float)
    island = g[..., 3] > 250
    # the island's lawn: the ground raster is opaque there; keep a 5 dp margin off its edge for the rim's tufts
    away = nd.distance_transform_edt(~island) / K
    a = np.clip((away - 5) / 8, 0, 1)
    h = a.shape[0]
    fade = np.clip((h - 1 - np.arange(h)) / (14 * K), 0, 1)[:, None]  # gone before the raster's end
    return a * fade


def hint(level: int) -> None:
    import numpy as np
    from PIL import Image
    r = Image.open(CACHE / f"fg{level}.render.png").convert("RGB")
    m = Image.fromarray((255 * np.clip(mask(level) * 1.6, 0, 1)).astype(np.uint8))
    m.save(CACHE / f"fg{level}.mask.png")
    # attempt 1 blended 0.85: Klein painted dark masses on the ghosts left showing; attempt 2 is flat
    Image.composite(Image.new("RGB", r.size, TINT), r, m).save(CACHE / f"fg{level}.hint.png")


def paint(level: int, attempt: int) -> None:
    from PIL import Image
    sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
    import iso_loop as I
    import flux
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    h = Image.open(CACHE / f"fg{level}.hint.png")
    f = (0.97 * 768 * 768 / (h.width * h.height)) ** 0.5
    size = (int(h.width * f / 16) * 16, int(h.height * f / 16) * 16)
    i1 = CACHE / f"in_fg{level}_a{attempt}.png"
    outs = [CACHE / f"fg{level}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    h.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    assert each == 0.008, (size, each)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-43 fg{level} a{attempt}", "g8l_43")
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-43/fg{level}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"level": level, "size": size, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def cut(level: int, attempt: int, c: int) -> None:
    import numpy as np
    from PIL import Image
    r = np.asarray(Image.open(CACHE / f"fg{level}.render.png").convert("RGB"), float)
    g = np.asarray(Image.open(CACHE / f"fg{level}.ground.png").convert("RGBA"), float)
    m = mask(level)
    fit = (g[..., 3] == 255) & (m == 0)
    cand = np.asarray(Image.open(CACHE / f"fg{level}_a{attempt}_c{c}.png").convert("RGB")
                      .resize((r.shape[1], r.shape[0]), Image.LANCZOS), float)
    out = np.zeros(g.shape, np.uint8)
    for ch in range(3):
        a, b = np.linalg.lstsq(np.vstack([r[fit][:, ch], np.ones(fit.sum())]).T, g[fit][:, ch], rcond=None)[0]
        out[..., ch] = np.clip((a * cand[..., ch] + b) * VALUE, 0, 255)
    out[..., 3] = np.round(255 * m)
    out[out[..., 3] == 0, :3] = 0
    name = f"fg-l{level:02d}.webp"
    d = ROOT / "content/village/paint/ground"
    Image.fromarray(out).save(d / name, "WEBP", quality=90, method=6, exact=True)
    gp = ROOT / "content/village/map/ground-paint.json"
    spec = json.loads(gp.read_text())
    spec["day"] = [e for e in spec["day"] if e["source"] != name]
    x, y, w, h = BOXES[level]
    spec["day"].append({"kind": "dressing", "source": name, "box": {"x": x, "y": y, "w": w, "h": h},
                        "from": level, "until": level})
    gp.write_text(json.dumps(spec, indent=2) + "\n")
    side = CACHE / f"fg{level}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    pp = d / "provenance.json"
    prov = json.loads(pp.read_text())
    prov[name] = {
        "model": f"FLUX Klein (flux-3-image-klein, Black Forest Labs API), G8L-43 attempt {attempt}, candidate {c}, seed {seed}, prompt PROMPT in docs/architecture/engine/g8-look/tracks/g8l-43/foreground.py",
        "derived_from": f"the level {level} day scene over the box (tracks/g8l-43/box.ts.txt), the band below the island tinted flat, mask by tracks/g8l-43/foreground.py",
        "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
        "how": f"G8L-43: the countryside below the island at level {level} (the bottom of the screen), over the terrain tile's khaki and ghost tree masses; cut under the feathered mask, faded out before the ground raster's end, mapped from the scene's colours to the ground's by a per-channel linear fit, WebP q90 (alpha lossless)",
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(gp), str(pp)], capture_output=True)
    print("cut", name)


if __name__ == "__main__":
    cmd, level = sys.argv[1], int(sys.argv[2])
    {"hint": lambda: hint(level), "paint": lambda: paint(level, int(sys.argv[3])),
     "cut": lambda: cut(level, int(sys.argv[3]), int(sys.argv[4]))}[cmd]()
