"""G8L-47: the whole ground of every level repainted by OpenAI (gpt-image-2.6-sunburst), put in the game.

One painting per distinct ground (levels 1 to 9 each, 10 to 12 share one: same rim, plots and roads), made from the
WHOLE ground area (groundAt(n).area, x -638 y -230, 1156 x 748 dp), not the app's frame, so the island's west is painted
too. The input is the level's ground as the bake draws it before the cast shadows and the heart grade (flat.ts, the
plaza left out: the owner moved the statue off the centre) seen through the day veil, laid over the land around it
(land-box.ts); the paving cross is redrawn as earth paths meeting at a plain crossroads. The candidate is registered
back on the input (OpenCV ECC, affine), measured against the walked bands, mapped to the ground's stored colours (a
per-channel fit over the meadow, the bake's grass calm undone), graded to the bible's palette (GRADE) and laid as ONE
layer per level, `land-lNN.webp` (RGBA, the level's ground alpha), drawn twice by the engine with no code change:
- kind `rim` (uncut, after the interior): grass, roads, plots, rim, everything the island shows, the stream excepted;
- kind `stream` (inside the stream's course and banks): the water.
It replaces the round 3 layers it covers (rim-lNN, earth, cobbles, roads-*, stream.webp, plots-*, fields, plaza); the
interior stays listed under it (a level must keep one), the props of levels 1 to 3 (camp, stakes, well, logs) on top.

    U="uv run --no-project --with opencv-python-headless --with numpy --with pillow --with scipy python -I"
    PLAZA=0 npx tsx <here>/flat.ts <n> <cache>                 # f<n>.flat.png + masks, 4 px per dp
    npx tsx <here>/land-box.ts <n> day -638 -230 1156 748 2 <cache>/b<n>.png
    $U land47.py prep <n>
    $U land47.py paint <n> <c> [complexity]                    # one call, ledger.jsonl here, cap CAP
    $U land47.py measure <n> <c|klein>                         # register, road in band, drift -> measures.json
    $U land47.py cut <n> <c> <from> <until>                    # content/village/paint/ground/land-lNN.webp + json
"""
import json, pathlib, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-47"
AREA = (-638, -230, 1156, 748)
K = 2  # px per dp of everything here (the flat renders are at 4 and are box-downscaled)
SEND = (2304, 1488)
CREAM = (242, 226, 180)
VEIL = 0.2948
MODEL = "gpt-image-2.6-sunburst"
SESSION = "g8l-47"
CAP = 5.00
LEDGER = HERE / "ledger.jsonl"
GRASS_CALM = {"detail": 0.72, "sat": 0.92, "lift": 2}
# point 4: the ground under the buildings' value and saturation (measured in measures.json "palette")
GRADE = {"sat": 0.70, "value": 0.97}

PROMPT = (
    "Image 1 is the whole ground of a small village seen from above at an angle (an isometric view, the top of the "
    "picture is farther away): a grassy island bordered by a low stone rim, bare earth paths, a stream crossing the "
    "island, a few patches of turned earth, and fields and woods around it. Repaint this same ground as one "
    "hand-painted gouache illustration, the way a background painter of a Franco-Belgian comic would, keeping the "
    "layout exactly: every path, the stream, the stone rim, every patch of earth, every tree and every field stay "
    "exactly where they are, with the same course and the same width; nothing moves and nothing is added. "
    "The paths are trodden bare earth in a muted earth brown (desaturated raw umber and ochre), neither grey nor "
    "orange; their edges are irregular, the width swells and narrows a little inside its course, grass tufts bite into "
    "both edges, and the corners are worn round where feet cut across. The long main paths look more used, with bare "
    "earth and two faint ruts; the short side paths are narrower, with a little grass along their middle. Near the "
    "middle the paths meet at a plain worn earth crossroads: no paving, no flagstones, no square. "
    "The grass is a quiet desaturated olive green with gentle variety: a few paler worn patches, darker hollows in "
    "soft shade, a few tiny low flowers here and there; no repeated tuft, no stamped pattern. "
    "The patches of turned earth are dug soil in soft rows, darker than the paths. "
    "The stream is water you can see into, slate blue, darker in its middle and lighter at its edges, with a narrow "
    "bank of wet brown earth on each side, small grey pebbles, a few clumps of reeds, a little pale foam where it "
    "bends; it keeps its course and its width. "
    "The rim is a low weathered dry-stone edge, grass spilling over it. Around the island the fields, hedges and woods "
    "are calm muted painted patches, lower in contrast than the island. "
    "One light from the upper left, soft shadows to the lower right. A limited desaturated palette: olive greens, "
    "grey-ochre earth, grey stone, slate water, no brighter and no greener than image 1. Same camera, framing and scale. "
    "Calm: no building, no house, no person, no animal, no cart, no fence, no prop, no text, no new object.")


def np_():
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    return np, Image, nd


def size():
    return AREA[2] * K, AREA[3] * K


def flat(n):
    """The level's flat ground (stored colours, calmed, no shadow) at K, straight RGBA as floats."""
    np, Image, _ = np_()
    im = Image.open(WORK / f"f{n}.flat.png").convert("RGBA")
    a = np.asarray(im, float)
    pre = a[..., :3] * a[..., 3:4] / 255
    ch = [Image.fromarray(c.astype(np.float32), "F").resize(size(), Image.BOX)
          for c in (pre[..., 0], pre[..., 1], pre[..., 2], a[..., 3])]
    p = np.dstack([np.asarray(c) for c in ch])
    al = p[..., 3:4]
    return np.dstack([np.where(al > 0, p[..., :3] * 255 / np.maximum(al, 1e-6), 0), al])


def mask(n, name):
    np, Image, _ = np_()
    m = np.asarray(Image.open(WORK / f"f{n}.{name}.pgm").convert("L").resize(size(), Image.BOX), float) / 255
    return m > 0.5


def crossroads(n):
    """The paving cross redrawn as earth paths: its arms kept, its round bulge (the plaza) replaced by the arms' axes
    carried through to the middle. Empty below the level that has the paving."""
    np, _, nd = np_()
    pav = mask(n, "paving")
    if pav.sum() == 0:
        return pav
    d = nd.distance_transform_edt(pav)
    hw = float(np.median(d[(d >= 1.5) & (d == nd.maximum_filter(d, 5))]))  # the arms' half width, px
    yy, xx = np.mgrid[-int(2 * hw) - 1 : int(2 * hw) + 2, -int(2 * hw) - 1 : int(2 * hw) + 2]
    bulge = nd.binary_opening(pav, xx ** 2 + yy ** 2 <= (1.8 * hw) ** 2)
    arms = pav & ~nd.binary_dilation(bulge, iterations=2)
    out = arms.copy()
    cy, cx = [float(v) for v in np.argwhere(bulge).mean(0)] if bulge.any() else [float(v) for v in np.argwhere(pav).mean(0)]
    lab, k = nd.label(arms)
    H, W = pav.shape
    gy, gx = np.mgrid[0:H, 0:W]
    for i in range(1, k + 1):
        pts = np.argwhere(lab == i)
        if len(pts) < 50:
            continue
        near = pts[np.argmin(((pts - [cy, cx]) ** 2).sum(1))]
        # a thick segment from the arm's nearest point to the middle
        ay, ax = near
        vy, vx = cy - ay, cx - ax
        L = max(1e-6, (vy * vy + vx * vx) ** 0.5)
        t = np.clip(((gy - ay) * vy + (gx - ax) * vx) / (L * L), 0, 1)
        dist = np.hypot(gy - (ay + t * vy), gx - (ax + t * vx))
        out |= dist <= hw
    return out


def bands(n):
    """The walked earth: road_earth, road_stones, and the paving cross as redrawn (crossroads)."""
    np, _, _ = np_()
    return mask(n, "earth") | mask(n, "stones") | crossroads(n), mask(n, "stream")


def seen(a):
    np, _, _ = np_()
    return a * (1 - VEIL) + np.array(CREAM, float) * VEIL


def prep(n):
    np, Image, nd = np_()
    f = flat(n)
    rgb, al = f[..., :3].copy(), f[..., 3:4] / 255
    # the cross, and the grey cobble stubs road_stones still shows where its arms met the plaza
    cross = crossroads(n) | (mask(n, "stones") & (rgb[..., 0] - rgb[..., 2] < 30) & (al[..., 0] > 0.99))
    if cross.any():
        earth = mask(n, "earth") & (rgb[..., 0] - rgb[..., 1] > 8)
        col = rgb[earth].mean(0)
        lum = rgb @ [0.299, 0.587, 0.114]
        tex = (lum - nd.uniform_filter(lum, 9))[..., None] * 0.6
        soft = np.clip(nd.gaussian_filter(cross.astype(float), 1.2), 0, 1)[..., None]
        rgb = rgb * (1 - soft) + (col + tex) * soft
    b = np.asarray(Image.open(WORK / f"b{n}.png").convert("RGB").resize(size(), Image.LANCZOS), float)
    hint = seen(rgb) * al + b * (1 - al)
    h = Image.fromarray(np.clip(hint, 0, 255).astype(np.uint8))
    h.save(WORK / f"hint_l{n:02d}.png")
    h.resize(SEND, Image.LANCZOS).save(WORK / f"in_l{n:02d}.png")
    walk, stream = bands(n)
    c = hint.copy()
    c[walk] = c[walk] * 0.4 + np.array([255, 0, 0]) * 0.6
    c[stream] = c[stream] * 0.4 + np.array([0, 255, 255]) * 0.6
    Image.fromarray(c.astype(np.uint8)).resize((AREA[2], AREA[3])).save(WORK / f"bands_l{n:02d}.png")
    print("prep", n)


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def call(out, prompt, images, sz, quality="high", complexity="low"):
    """oai.py's call (openai_loop, `complexity` added to the form) with this round's session, ledger and cap."""
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai
    oai.SESSION, oai.LEDGER, oai.PROV = SESSION, LEDGER, HERE / "provenance.json"
    # the cap on what was really paid plus a call's real price with a margin (openai_loop still reserves its pessimistic
    # estimate against its own session cap of 5 $, which is what stops a runaway)
    if spent() + 0.25 > CAP:
        sys.exit(f"cap: {spent():.3f} $ spent of {CAP:.2f} $")
    oai.CAP = 1e9
    return oai.call(out, prompt, images, sz, quality, complexity)


def paint(n, c, complexity="low"):
    out = WORK / f"l{n:02d}_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    t = time.time()
    res = call(out, PROMPT, [WORK / f"in_l{n:02d}.png"], f"{SEND[0]}x{SEND[1]}", "high", complexity)
    print(json.dumps({"level": n, "c": c, "seconds": round(time.time() - t), **(res if isinstance(res, dict) else {})})[:400])


def register(n, c):
    import cv2
    np, Image, _ = np_()
    W, H = size()
    ref = np.asarray(Image.open(WORK / f"hint_l{n:02d}.png").convert("L"), np.float32)
    cand = np.asarray(Image.open(WORK / f"l{n:02d}_c{c}.png").convert("RGB").resize((W, H), Image.LANCZOS), np.float32)
    g = lambda a: cv2.GaussianBlur(a, (0, 0), 3)
    m = np.eye(2, 3, dtype=np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6)
    _, m = cv2.findTransformECC(g(ref), g(cv2.cvtColor(cand, cv2.COLOR_RGB2GRAY)), m, cv2.MOTION_AFFINE, crit, None, 5)
    warped = cv2.warpAffine(cand, m, (W, H), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP,
                            borderMode=cv2.BORDER_REFLECT)
    return np.clip(warped, 0, 255).astype(np.uint8), m


def roadish(a, walk, island):
    """land.py check's road colour: lighter than 90 % and warmer than half of the island's meadow."""
    np, _, nd = np_()
    a = a.astype(float)
    lum, warm = a @ [0.299, 0.587, 0.114], a[..., 0] - a[..., 2]
    meadow = island & ~nd.binary_dilation(walk, iterations=6 * K)
    return (lum > np.percentile(lum[meadow], 90)) & (warm > np.percentile(warm[meadow], 50))


def ridge(m):
    np, _, nd = np_()
    d = nd.distance_transform_edt(m)
    return (d >= 1.5) & (d == nd.maximum_filter(d, 5))


def measure(n, c):
    np, Image, nd = np_()
    walk, stream = bands(n)
    island = (flat(n)[..., 3] > 250) & ~nd.binary_dilation(stream, iterations=3 * K)
    hint = np.asarray(Image.open(WORK / f"hint_l{n:02d}.png").convert("RGB"))
    if c == "klein":
        a, m = hint, None
    elif str(c).endswith("fix"):
        a, m = np.asarray(Image.open(WORK / f"l{n:02d}_c{c[:-3]}.fix.png").convert("RGB")), None
    else:
        a, m = register(n, c)
        Image.fromarray(a).save(WORK / f"l{n:02d}_c{c}.reg.png")
    clean = lambda r: nd.binary_opening(r, iterations=2)
    road = roadish(a, walk, island) & island
    ref = roadish(hint, walk, island) & island
    near = nd.binary_dilation(walk, iterations=6 * K)
    middle = nd.binary_erosion(walk, iterations=2 * K)
    road_c, ref_c = clean(road) & near, clean(ref) & near
    dist = nd.distance_transform_edt(~ridge(road_c)) / K
    pts = ridge(ref_c) & walk
    drift = dist[pts] if c != "klein" else np.zeros(1)
    out = {
        "middle_road": round(float(road[middle].mean()), 3),
        "outside_band_share": round(float((road_c & ~nd.binary_dilation(walk, iterations=K)).sum() / max(1, road_c.sum())), 3),
        "centre_drift_dp_median": round(float(np.median(drift)), 2),
        "centre_drift_dp_p90": round(float(np.percentile(drift, 90)), 2),
    }
    if m is not None:
        out["register"] = {"scale_x": round(float(np.hypot(m[0, 0], m[1, 0])), 4),
                           "scale_y": round(float(np.hypot(m[0, 1], m[1, 1])), 4),
                           "shift_dp": [round(float(m[0, 2]) / K, 1), round(float(m[1, 2]) / K, 1)]}
    mf = HERE / "measures.json"
    allm = json.loads(mf.read_text()) if mf.exists() else {}
    allm.setdefault(f"level-{n:02d}", {})[str(c)] = out
    mf.write_text(json.dumps(allm, indent=1, sort_keys=True) + "\n")
    print(json.dumps({f"level {n} {c}": out}))


def uncalm(out, t):
    """The calm the bake lays over the island (decor-recede.ts tonePixel, box radius 6 px at 4 px per dp) undone."""
    np, _, nd = np_()
    base = nd.uniform_filter(out, (7, 7, 1))
    v = base + (out - base) / t["detail"]
    y = (v @ [0.299, 0.587, 0.114])[..., None]
    return y + (v - t["lift"] - y) / t["sat"]


def grade(a, g=GRADE):
    np, _, _ = np_()
    y = (a @ [0.299, 0.587, 0.114])[..., None]
    return (y + (a - y) * g["sat"]) * g["value"]


def fitted(n, c):
    """The retouched candidate in the flat ground's colours: each channel's mean and spread matched over the island's
    meadow (a least-squares fit shrinks the slope where the painting differs from the old ground, which is the point,
    and the land came out a flat dark veil: the night's lesson), then the paths brought to the old paths' mean value
    weighted by how warm each pixel is, so they stay the lightest ground (bible rule 3)."""
    np, Image, nd = np_()
    f = flat(n)
    reg = WORK / f"l{n:02d}_c{c}.fix.png"
    a = np.asarray(Image.open(reg).convert("RGB"), float) if reg.exists() else register(n, c)[0].astype(float)
    walk, stream = bands(n)
    fit = (f[..., 3] > 250) & ~nd.binary_dilation(walk | stream, iterations=6 * K)
    out = np.empty_like(a)
    for ch in range(3):
        cm, cs = a[fit][:, ch].mean(), a[fit][:, ch].std()
        fm, fs = f[fit][:, ch].mean(), f[fit][:, ch].std()
        out[..., ch] = fm + (a[..., ch] - cm) * fs / cs
    lum = lambda x: x @ [0.299, 0.587, 0.114]
    warm = np.clip((out[..., 0] - out[..., 1]) / 20, 0, 1)
    inner = nd.binary_erosion(walk, iterations=K) & (f[..., 3] > 250)
    old = inner & (f[..., 0] - f[..., 1] > 8)
    gain = lum(f[..., :3])[old].mean() / lum(out)[inner & (warm > 0.5)].mean()
    print("level", n, "road value gain", round(float(gain), 3))
    out = out * (1 + (gain - 1) * warm[..., None])
    return out, f


def ledger_entry(name, entry):
    pp = ROOT / "content/village/paint/ground/provenance.json"
    prov = json.loads(pp.read_text())
    prov[name] = entry
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")


# the round 3 layers a land layer covers: dropped from the levels it spans
COVERED = ("rim-l", "earth.webp", "cobbles.webp", "roads-", "stream.webp", "plots-", "fields.webp", "plaza.webp")


def retouch(n, c):
    """Retouch after generation: the road colour the painting put outside the walked band (3 dp of slack) filled from
    the grass around it (OpenCV inpaint), so no road shows where nobody walks."""
    import cv2
    np, Image, nd = np_()
    walk, stream = bands(n)
    island = (flat(n)[..., 3] > 250) & ~nd.binary_dilation(stream, iterations=3 * K)
    a = np.asarray(Image.open(WORK / f"l{n:02d}_c{c}.reg.png").convert("RGB"))
    road = nd.binary_opening(roadish(a, walk, island) & island, iterations=2)
    # 3 dp of slack: the corners the painting wore round (an inner corner cut across) stay
    out = road & nd.binary_dilation(walk, iterations=6 * K) & ~nd.binary_dilation(walk, iterations=3 * K)
    hole = nd.binary_dilation(out, iterations=2)
    # filled from the grass only (a normalised blur that never samples the band or the road), so the band's earth does
    # not bleed back into the hole as it does with an inpaint from the hole's whole border
    ok = (~nd.binary_dilation(road | walk, iterations=2) & ~hole).astype(float)
    num = cv2.GaussianBlur(a.astype(float) * ok[..., None], (0, 0), 3 * K)
    den = cv2.GaussianBlur(ok, (0, 0), 3 * K)[..., None]
    wide = (cv2.GaussianBlur(a.astype(float) * ok[..., None], (0, 0), 12 * K)
            / np.maximum(cv2.GaussianBlur(ok, (0, 0), 12 * K)[..., None], 1e-3))
    t = np.clip(den / 0.2, 0, 1)  # far from any grass the narrow blur has nothing to say: the wide one fills
    grass = t * num / np.maximum(den, 1e-3) + (1 - t) * wide
    soft = np.clip(cv2.GaussianBlur(hole.astype(float), (0, 0), 2.0) * 1.5, 0, 1)[..., None]
    fix = np.clip(a * (1 - soft) + grass * soft, 0, 255).astype(np.uint8)
    Image.fromarray(fix).save(WORK / f"l{n:02d}_c{c}.fix.png")
    print("retouched", n, c, int(out.sum()), "px")


def cut(n, c, lo, hi):
    np, Image, _ = np_()
    retouch(n, c)
    out, f = fitted(n, c)
    res = grade(uncalm(out, GRASS_CALM))
    al = f[..., 3:4]
    rgb = np.where(al > 0, res, 0)
    o = np.dstack([np.clip(rgb, 0, 255), np.round(al)]).astype(np.uint8)
    d = ROOT / "content/village/paint/ground"
    name = f"land-l{n:02d}.webp"
    Image.fromarray(o, "RGBA").save(d / name, "WEBP", quality=90, method=6, exact=True)
    gp = ROOT / "content/village/map/ground-paint.json"
    spec = json.loads(gp.read_text())
    x, y, w, h = AREA
    box = {"x": x, "y": y, "w": w, "h": h}
    day = []
    for e in spec["day"]:
        if e["source"] == name:
            continue
        if e["source"].startswith(COVERED) and not (e["until"] < lo or e["from"] > hi):
            # keep only the part of its range outside [lo, hi]
            if e["from"] < lo:
                day.append({**e, "until": lo - 1})
            if e["until"] > hi:
                day.append({**e, "from": hi + 1})
            continue
        day.append(e)
    day.append({"kind": "rim", "source": name, "box": box, "from": lo, "until": hi})
    day.append({"kind": "stream", "source": name, "box": box, "from": lo, "until": hi})
    spec["day"] = day
    gp.write_text(json.dumps(spec, indent=2) + "\n")
    ledger_entry(name, {
        "model": f"{MODEL} (OpenAI Images API, edits, quality high, complexity low), G8L-47 level {n} candidate {c}, "
                 "prompt PROMPT in docs/architecture/engine/g8-look/tracks/g8l-47/land47.py",
        "derived_from": f"the level {n} ground (flat.ts, no plaza, no cast shadow) over the land around it (land-box.ts)",
        "licence": "OpenAI terms: the API customer owns the output",
        "how": ("G8L-47: the whole ground of levels %d to %d repainted as one painting, registered back (ECC affine), "
                "matched (mean and spread per channel) to the ground's colours over the meadow, the paths brought to the old paths' value, the grass calm undone, graded (saturation x%.2f, "
                "value x%.2f), cut to the level's ground alpha, %d px per dp, WebP q90 (alpha lossless); drawn as the "
                "level's rim layer and inside the stream" % (lo, hi, GRADE["sat"], GRADE["value"], K)),
    })
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(gp), str(d / "provenance.json")],
                   capture_output=True)
    print("cut", name, lo, hi)


if __name__ == "__main__":
    cmd, n = sys.argv[1], int(sys.argv[2])
    rest = sys.argv[3:]
    if cmd == "prep":
        prep(n)
    elif cmd == "paint":
        paint(n, int(rest[0]), *(rest[1:]))
    elif cmd == "measure":
        measure(n, int(rest[0]) if rest[0].isdigit() else rest[0])
    elif cmd == "cut":
        cut(n, *map(int, rest))
