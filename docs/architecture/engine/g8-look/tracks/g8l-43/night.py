"""G8L-43 round 3: a painted night ground, derived from the painted day. The night was the day ground graded by a tone
curve (ground-night.ts): the day under a blue veil, the roads flattened into the grass, the day's cast shadows baked as
dark bands and every gap of the rim's paint turned black. Here each level's day ground (the live ground raster, roads,
stream and plots already painted, no building) is handed to Klein, which paints the same place by moonlight while
keeping the layout; the result is fitted per channel to the graded night over the island, so the night keeps its
palette and its value while taking the painting's moonlit structure (paths silver and readable, water with a glint,
no sun shadow), and is laid as the level's night layers (ground-paint.json `night`, drawn after the grade): a dressing
over the island feathered into the wild (which keeps the grade, darker than the island but visible), and the stream.

    # inputs, from the repo root (ground.ts and wild-mask.ts copied in from their .ts.txt):
    npx tsx <here>/ground.ts <n> day -638 -230 1156 748 <cache>/n<n>.day.png
    npx tsx <here>/ground.ts <n> night -638 -230 1156 748 <cache>/n<n>.night.png   # before any night layer
    npx tsx <here>/wild-mask.ts <n> <cache>/wild-<n>.pgm
    U="uv run --no-project --with numpy --with pillow --with scipy python -I"
    $U night.py hint <n>
    python3 -I night.py paint <n> <attempt> <candidates>      # Klein, probe g8l_43
    $U night.py cut <n> <attempt> <c>                         # content/village/paint/ground/night-lNN.webp + json
"""
import concurrent.futures, json, pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-43/r3"
AREA = (-638, -230, 1156, 748)  # every level's ground area (groundAt(n).area)
OUT_K = 2
CREAM = (242, 226, 180)
VEIL = 0.2948
SPREAD = 1.15  # a little more value range than the grade had (the night judge: "the day under a blue veil")
LIFT = 1.12  # the island a little brighter than the old grade (level 1 by night was almost unreadable)
PROMPT = (
    "Image 1 is a hand-painted map of a village meadow seen from above at an angle, inked like a Belgian comic, by day. "
    "Paint exactly the same place at night under a cool full moon: the grass deep blue green with a little of its moss "
    "and ochre left, the dirt paths pale silvery grey brown and still clearly the lightest ground, the stream dark "
    "slate water with a thin silver glint of moonlight, the stones and paving cool grey, the vegetable plots dark, the "
    "stone rim and the land around it darker, soft and even moonlight with no hard shadow. No lamp, no fire, no window, "
    "no glow, no stars, no fog. Keep every shape exactly where it is: the same paths, stream, plots, flowers and tufts, "
    "the same brush strokes and ink marks, the same camera and framing.")


def _np():
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    return np, Image, nd


def hint(n: int) -> None:
    np, Image, _ = _np()
    g = np.asarray(Image.open(CACHE / f"n{n}.day.png").convert("RGB"), float)
    seen = g * (1 - VEIL) + np.array(CREAM, float) * VEIL
    Image.fromarray(np.clip(seen, 0, 255).astype(np.uint8)).save(CACHE / f"n{n}.hint.png")


def paint(n: int, attempt: int, count: int) -> None:
    from PIL import Image
    sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
    import iso_loop as I
    import flux
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    h = Image.open(CACHE / f"n{n}.hint.png")
    f = (0.995 * 2048 * 2048 / (h.width * h.height)) ** 0.5
    size = (int(h.width * f / 16) * 16, int(h.height * f / 16) * 16)
    i1 = CACHE / f"in_n{n}_a{attempt}.png"
    outs = [CACHE / f"n{n}_a{attempt}_c{i}.png" for i in range(count)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    h.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    assert each <= 0.014, (size, each)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-43 r3 night{n} a{attempt}", "g8l_43")
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-43/night{n}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"level": n, "size": size, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def cut(n: int, attempt: int, c: int) -> None:
    np, Image, nd = _np()
    x, y, w, h = AREA
    size = (w * OUT_K, h * OUT_K)
    night = np.asarray(Image.open(CACHE / f"n{n}.night.png").convert("RGB").resize(size, Image.BOX), float)
    cand = np.asarray(Image.open(CACHE / f"n{n}_a{attempt}_c{c}.png").convert("RGB").resize(size, Image.LANCZOS), float)
    wild = np.asarray(Image.open(CACHE / f"wild-{n}.pgm").resize(size, Image.BILINEAR), float) / 255
    fit = wild < 0.3
    # mean and spread per channel, not a least-squares fit: where the painting differs from the grade (that is the
    # point) a regression shrinks its slope and the night comes out as a flat veil
    out = np.empty_like(cand)
    for ch in range(3):
        cm, cs = cand[fit][:, ch].mean(), cand[fit][:, ch].std()
        nm, ns = night[fit][:, ch].mean(), night[fit][:, ch].std()
        out[..., ch] = (nm + (cand[..., ch] - cm) * ns / cs * SPREAD) * LIFT
    # laid on the island, feathered out where the land turns wild (the grade keeps the wild)
    t = np.clip((0.75 - wild) / 0.5, 0, 1)
    alpha = nd.gaussian_filter(t * t * (3 - 2 * t), 4 * OUT_K)
    # never over a hole of the day ground (a rim bay shows the world tile under it): the painting has it black
    held = np.asarray(Image.open(CACHE / f"n{n}.day.png").getchannel("A").resize(size, Image.BOX), float) / 255
    alpha *= held ** 2
    o = np.dstack([np.clip(out, 0, 255), np.round(255 * alpha)]).astype(np.uint8)
    o[o[..., 3] == 0, :3] = 0
    name = f"night-l{n:02d}.webp"
    d = ROOT / "content/village/paint/ground"
    Image.fromarray(o, "RGBA").save(d / name, "WEBP", quality=88, method=6, exact=True)
    gp = ROOT / "content/village/map/ground-paint.json"
    spec = json.loads(gp.read_text())
    spec["night"] = [e for e in spec["night"] if e["source"] != name]
    box = {"x": x, "y": y, "w": w, "h": h}
    spec["night"] += [{"kind": k, "source": name, "box": box, "from": n, "until": n} for k in ("stream", "dressing")]
    spec["night"].sort(key=lambda e: (e["from"], e["kind"]))
    gp.write_text(json.dumps(spec, indent=2) + "\n")
    side = CACHE / f"n{n}_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    pp = d / "provenance.json"
    prov = json.loads(pp.read_text())
    prov[name] = {
        "model": (f"FLUX Klein (flux-3-image-klein, Black Forest Labs API), G8L-43 round 3 night{n} attempt {attempt}, "
                  f"candidate {c}, seed {seed}, prompt PROMPT in docs/architecture/engine/g8-look/tracks/g8l-43/night.py"),
        "derived_from": f"the level {n} DAY ground raster as seen by day (tracks/g8l-43/ground.ts.txt), no building",
        "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
        "how": (f"G8L-43 round 3: level {n}'s ground by moonlight, painted from its painted day, matched per channel "
                f"(mean, spread x{SPREAD}) to the graded night over the island and lifted {LIFT}, laid after the grade as a dressing (and the "
                "stream) feathered out where ground-night.ts wildness passes 0.5, 2 px per dp, WebP q88"),
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(gp), str(pp)], capture_output=True)
    print("cut", name)


if __name__ == "__main__":
    cmd, n = sys.argv[1], int(sys.argv[2])
    rest = list(map(int, sys.argv[3:]))
    {"hint": lambda: hint(n), "paint": lambda: paint(n, *rest), "cut": lambda: cut(n, *rest)}[cmd]()
