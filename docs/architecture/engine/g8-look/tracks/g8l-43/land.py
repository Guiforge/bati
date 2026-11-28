"""G8L-43 round 3: the roads and the stream PAINTED, in context. Rounds 1 and 2 regraded the code's road texture and
the stream's recolour and stalled at 5.3: a ribbon of constant width, right angles, no rut, no grass edge; a flat band
of water. Here the level's real ground (the live ground raster, no building) is handed to Klein, which repaints the
paths as trodden earth and the stream as water with banks while keeping the layout (Klein keeps geometry); the result
is mapped back to the ground's colours by a per-channel linear fit over the untouched meadow, then to each layer's
source space by a second fit over the layer's own pixels (the road and grass calm undone on average), and laid:
- roads: a `road` layer (looks road_earth) per level range whose network is the same, drawn by the engine inside the
  walked bands only (ROAD_EDGE), so the paint cannot leave the cells the villagers walk; Klein's grass inside a band is
  the grass biting its edge, its fading ends the ends;
- stream: stream.webp replaced at twice its resolution, drawn by the engine inside the stream's own course and banks.

    # inputs, from the repo root (ground.ts and road-mask.ts copied in from their .ts.txt):
    npx tsx <here>/ground.ts <level> day -460 -140 760 480 <cache>/g<level>.ground.png
    npx tsx <here>/road-mask.ts <cache>                     # road-<n>-earth.pgm, road-<n>-stone.pgm
    npx tsx <here>/stream-mask.ts 12 <cache>                # stream-12-<i>.pgm
    U="uv run --no-project --with numpy --with pillow --with scipy python -I"
    $U land.py hint <level>
    python3 -I land.py paint <level> <attempt>               # Klein, 3 candidates, probe g8l_43
    $U land.py roads <level> <attempt> <c> <from> <until>    # content/village/paint/ground/roads-lNN.webp + json
    $U land.py stream <level> <attempt> <c>                  # content/village/paint/ground/stream.webp
    $U land.py check <level> <attempt> <c>                   # does the painted road sit on the walked band
"""
import concurrent.futures, json, pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-43/r3"
BOX = (-460, -140, 760, 480)  # map dp: the island's roads and its stream
K = 4  # the ground raster's px per dp
EARTH = (-392.26, -299.25, 856, 880, 2)  # road-mask.ts's box and scale
STREAM = (-454, -95, 741, 393)  # stream.webp's box (stream-mask.ts: 1024 x 544)
OUT_K = 2  # the painted layers' px per dp
CREAM = (242, 226, 180)
VEIL = 0.2948  # the day veil the stored paint is pre-compensated for (ground-paint.md)
PROMPT = (
    "Image 1 is a hand-painted map of a village meadow seen from above at an angle, inked like a Belgian comic. "
    "Repaint only the pale dirt paths and the dark stream, so they look painted by hand with visible brush strokes. "
    "The paths become trodden earth tracks in warm umber and ochre: two darker worn ruts along their middle, small "
    "scattered stones and pebbles, tufts of grass biting into both edges and a thin strip of grass along the middle "
    "where it is less walked, the width swelling and narrowing a little, every corner rounded into a soft curve, and "
    "each end thinning out into the grass. The stream becomes clear slate blue water with depth, dark in its middle and "
    "lighter where it is shallow, a strip of wet brown mud and small grey pebbles along both banks, a few small clumps of "
    "reeds on the banks, small pale ripples and a little white foam where it bends, its width breathing gently. Keep "
    "everything else exactly as it is: the grass, the flowers, the paved square, the vegetable plots, the stone rim, the "
    "same colours, camera and framing; the paths and the stream stay exactly where they are, the same course and the "
    "same size.")


def _np():
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    return np, Image, nd


def grid():
    """Map dp of every pixel centre of the ground render."""
    np, _, _ = _np()
    x, y, w, h = BOX
    ys, xs = np.mgrid[0 : h * K, 0 : w * K]
    return x + (xs + 0.5) / K, y + (ys + 0.5) / K


def sample(img, box, k, mx, my):
    """Nearest sample of `img` (array, box at k px per dp) at map points; outside the image: 0."""
    np, _, _ = _np()
    u = np.floor((mx - box[0]) * k).astype(int)
    v = np.floor((my - box[1]) * k).astype(int)
    ok = (u >= 0) & (v >= 0) & (u < img.shape[1]) & (v < img.shape[0])
    out = np.zeros(mx.shape + img.shape[2:], img.dtype)
    out[ok] = img[v[ok], u[ok]]
    return out


def bands(level: int):
    """The level's earth and stone road bands and its stream (course and banks) over the ground render."""
    np, Image, _ = _np()
    mx, my = grid()
    ex, ey, _, _, ek = EARTH
    earth = sample(np.asarray(Image.open(CACHE / f"road-{level}-earth.pgm")) > 0, (ex, ey), ek, mx, my)
    stone = sample(np.asarray(Image.open(CACHE / f"road-{level}-stone.pgm")) > 0, (ex, ey), ek, mx, my)
    sk = 1024 / STREAM[2]
    stream = np.zeros(mx.shape, bool)
    for i in range(4):
        stream |= sample(np.asarray(Image.open(CACHE / f"stream-12-{i}.pgm")) > 0, STREAM, sk, mx, my)
    return earth, stone, stream


def seen(a):
    np, _, _ = _np()
    return a * (1 - VEIL) + np.array(CREAM, float) * VEIL


def hint(level: int) -> None:
    np, Image, _ = _np()
    g = np.asarray(Image.open(CACHE / f"g{level}.ground.png").convert("RGBA"), float)
    rgb = seen(g[..., :3])
    # off the island: a flat dark ground, so Klein paints nothing there
    a = g[..., 3:4] / 255
    rgb = rgb * a + np.array([40, 44, 38.0]) * (1 - a)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(CACHE / f"g{level}.hint.png")


def paint(level: int, attempt: int) -> None:
    from PIL import Image
    sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
    import iso_loop as I
    import flux
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    h = Image.open(CACHE / f"g{level}.hint.png")
    f = (0.97 * 2048 * 2048 / (h.width * h.height)) ** 0.5
    f = min(f, 2.5 / K)  # 2.5 px per dp is enough for a rut
    size = (int(h.width * f / 16) * 16, int(h.height * f / 16) * 16)
    i1 = CACHE / f"in_g{level}_a{attempt}.png"
    outs = [CACHE / f"g{level}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    h.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    assert each <= 0.014, (size, each)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-43 r3 land{level} a{attempt}", "g8l_43")
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-43/land{level}"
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


def fitted(level: int, attempt: int, c: int):
    """The candidate in the ground raster's stored colours: a per-channel linear fit over the meadow it did not touch."""
    np, Image, nd = _np()
    g = np.asarray(Image.open(CACHE / f"g{level}.ground.png").convert("RGBA"), float)
    cand = np.asarray(Image.open(CACHE / f"g{level}_a{attempt}_c{c}.png").convert("RGB")
                      .resize((g.shape[1], g.shape[0]), Image.LANCZOS), float)
    earth, stone, stream = bands(level)
    near = nd.binary_dilation(earth | stone | stream, iterations=8 * K)
    fit = (g[..., 3] == 255) & ~near
    out = np.empty_like(cand)
    for ch in range(3):
        a, b = np.linalg.lstsq(np.vstack([cand[fit][:, ch], np.ones(fit.sum())]).T, g[fit][:, ch], rcond=None)[0]
        out[..., ch] = a * cand[..., ch] + b
    return out, g, (earth, stone, stream)


# decor-recede.ts CALM: the grass pass on the island, and the road's whole calm (its own pass with the grass one)
GRASS_CALM = {"detail": 0.72, "sat": 0.92, "lift": 2}
ROAD_CALM = {"detail": 0.7, "sat": 1, "lift": 3}  # its saturation kept: undone, the earth read orange


def uncalm(out, t):
    """The calm the bake lays over a layer (decor-recede.ts tonePixel, box radius 6 px) undone, so it is not taken twice."""
    np, _, nd = _np()
    base = nd.uniform_filter(out, (13, 13, 1))
    v = base + (out - base) / t["detail"]
    y = (v @ [0.299, 0.587, 0.114])[..., None]
    return y + (v - t["lift"] - y) / t["sat"]


def downscale(a, size):
    np, Image, _ = _np()
    ch = [Image.fromarray(a[..., i].astype(np.float32), "F").resize(size, Image.BOX) for i in range(a.shape[2])]
    return np.dstack([np.asarray(x) for x in ch])


def ledger(name: str, entry: dict) -> None:
    d = ROOT / "content/village/paint/ground"
    pp = d / "provenance.json"
    prov = json.loads(pp.read_text())
    prov[name] = entry
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")


def seed_of(level, attempt, c):
    side = CACHE / f"g{level}_a{attempt}_c{c}.json"
    return json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"


def model(level, attempt, c):
    return (f"FLUX Klein (flux-3-image-klein, Black Forest Labs API), G8L-43 round 3 land{level} attempt {attempt}, "
            f"candidate {c}, seed {seed_of(level, attempt, c)}, prompt PROMPT in "
            "docs/architecture/engine/g8-look/tracks/g8l-43/land.py")


LICENCE = "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use"


LOOKS = {"earth": ("earth.webp", ["road_earth"]), "stone": ("cobbles.webp", ["road_paving", "road_stones"])}


def roads(level: int, attempt: int, c: int, lo: int, hi: int) -> None:
    """A road layer per look. Only where the old road paint showed as earth: some walked bands (23 cells sent back to
    grass by G8L-10/14) are painted grass in earth.webp, and the paved square and cross in cobbles.webp stay stone."""
    np, Image, nd = _np()
    out, g, (earth, stone, _) = fitted(level, attempt, c)
    # the paths stay the lightest ground (bible rule 3): the painted earth brought to the old road's mean value,
    # weighted by how warm (how much earth, not grass) each pixel is
    warm = np.clip((out[..., 0] - out[..., 1]) / 20, 0, 1)
    old = nd.binary_erosion(earth, iterations=K) & (g[..., 0] - g[..., 1] > 8)
    lum = lambda a: a @ [0.299, 0.587, 0.114]
    gain = lum(g[..., :3])[old].mean() / lum(out)[old & (warm > 0.5)].mean()
    out = out * (1 + (gain - 1) * warm[..., None])
    print("road value gain", round(float(gain), 3))
    res = uncalm(out, ROAD_CALM)
    mx, my = grid()
    ex, ey, _, _, ek = EARTH
    x, y, w, h = BOX
    d = ROOT / "content/village/paint/ground"
    gp = ROOT / "content/village/map/ground-paint.json"
    spec = json.loads(gp.read_text())
    for look, band in (("earth", earth), ("stone", stone)):
        source, looks = LOOKS[look]
        src = sample(np.asarray(Image.open(d / source).convert("RGB"), float), (ex, ey), ek, mx, my)
        shown = band & (src[..., 0] - src[..., 1] > 8)
        shown = np.clip(nd.gaussian_filter(shown.astype(float), 1.5 * K) * 2, 0, 1)
        alpha = shown * nd.binary_dilation(band, iterations=4 * K)
        size = (w * OUT_K, h * OUT_K)
        rgba = downscale(np.dstack([res * alpha[..., None], alpha]), size)
        a = rgba[..., 3:4]
        rgb = np.where(a > 0, rgba[..., :3] / np.maximum(a, 1e-6), 0)
        o = np.dstack([np.clip(rgb, 0, 255), np.round(255 * a)]).astype(np.uint8)
        name = f"roads-{look}-l{level:02d}.webp"
        Image.fromarray(o, "RGBA").save(d / name, "WEBP", quality=90, method=6, exact=True)
        spec["day"] = [e for e in spec["day"] if e["source"] != name]
        at = next(i for i, e in enumerate(spec["day"]) if e["source"] == source) + 1
        spec["day"].insert(at, {"kind": "road", "source": name, "box": {"x": x, "y": y, "w": w, "h": h},
                                "from": lo, "until": hi, "looks": looks})
        ledger(name, {
            "model": model(level, attempt, c),
            "derived_from": f"the level {level} day ground raster over the box (tracks/g8l-43/ground.ts.txt), no building",
            "licence": LICENCE,
            "how": (f"G8L-43 round 3: the {look} roads of levels {lo} to {hi} that showed as earth painted in context "
                    "(trodden earth, ruts, stones, grass biting the edges, rounded corners, ends thinning out), fitted "
                    "to the ground's colours over the untouched meadow, the ground and road calm undone, kept where "
                    f"{source} showed earth on the walked band (the engine's road mask cuts the rest), {OUT_K} px per "
                    "dp, WebP q90 (alpha lossless)"),
        })
        print("cut", name)
    gp.write_text(json.dumps(spec, indent=2) + "\n")
    fmt(gp, d / "provenance.json")


def stream(level: int, attempt: int, c: int) -> None:
    np, Image, nd = _np()
    out, g, (_, _, course) = fitted(level, attempt, c)
    mx, my = grid()
    d = ROOT / "content/village/paint/ground"
    old = np.asarray(Image.open(d / "stream.webp").convert("RGB"), float)
    res = uncalm(out, GRASS_CALM)
    # stream.webp's box at OUT_K: the painted water where the render covers it, the old paint (upscaled) elsewhere
    x, y, w, h = BOX
    sx, sy, sw, sh = STREAM
    i0, j0 = int((sx - x) * K), int((sy - y) * K)
    crop = res[j0 : j0 + sh * K, i0 : i0 + sw * K]
    big = np.asarray(Image.fromarray(old.astype(np.uint8)).resize((sw * OUT_K, sh * OUT_K), Image.LANCZOS), float)
    new = downscale(crop, (sw * OUT_K, sh * OUT_K))
    o = np.where(new.sum(-1, keepdims=True) > 0, new, big)
    Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(d / "stream.webp", "WEBP", quality=90, method=6)
    ledger("stream.webp", {
        "model": model(level, attempt, c),
        "derived_from": f"the level {level} day ground raster over the box (tracks/g8l-43/ground.ts.txt), no building",
        "licence": LICENCE,
        "how": ("G8L-43 round 3: the stream painted in context (water with depth, wet mud and pebbles on the banks, "
                "reeds, ripples and foam), fitted to the ground's colours over the untouched meadow, the ground calm "
                "undone, drawn by the engine inside the stream's course and banks only, "
                f"{OUT_K} px per dp, WebP q90"),
    })
    fmt(d / "provenance.json")
    print("cut stream.webp")


def check(level: int, attempt: int, c: int) -> None:
    """Road-coloured pixels of the candidate: how much of the band's middle stays road, how much road Klein drew past it."""
    np, _, nd = _np()
    out, g, (earth, _, _) = fitted(level, attempt, c)
    lum = out @ [0.299, 0.587, 0.114]
    warm = out[..., 0] - out[..., 2]
    meadow = (g[..., 3] == 255) & ~nd.binary_dilation(earth, iterations=6 * K)
    road = (lum > np.percentile(lum[meadow], 90)) & (warm > np.percentile(warm[meadow], 50))
    middle = nd.binary_erosion(earth, iterations=2 * K)
    ring = nd.binary_dilation(earth, iterations=6 * K) & ~nd.binary_dilation(earth, iterations=2 * K)
    print(json.dumps({"middle_road": round(float(road[middle].mean()), 3),
                      "ring_road": round(float(road[ring].mean()), 3),
                      "meadow_road": round(float(road[meadow].mean()), 3)}))


def fmt(*files) -> None:
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", *map(str, files)], capture_output=True)


if __name__ == "__main__":
    cmd, level = sys.argv[1], int(sys.argv[2])
    rest = list(map(int, sys.argv[3:]))
    {"hint": lambda: hint(level), "paint": lambda: paint(level, *rest), "roads": lambda: roads(level, *rest),
     "stream": lambda: stream(level, *rest), "check": lambda: check(level, *rest)}[cmd]()
