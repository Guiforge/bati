"""G8L-46 test 1: the land repainted by OpenAI (gpt-image-2.6-sunburst), in context, compared with Klein's round 3.

Input: the land alone as the app frames it (g8l-43's terrain-only runner, level N day, --scale 2: 2.82 px per phone dp),
the map box only (412 x 775 dp, the 2186 top rows), sent at 1024 x 1920. Each candidate is registered back on that
input (OpenCV ECC, affine), and measured against the walked bands (g8l-43's road-N-earth/stone.pgm and stream-12-*.pgm,
in ~/.cache/bati-art-loop/iso/g8l-43/r3), carried to screen by the camera the png command frames (cam.json:
frameScene + coverOf, map dp -> px = (dp - cover.x) * 2, the still being 2 px per map dp).

    U="uv run --no-project --with opencv-python-headless --with numpy --with pillow --with scipy python -I"
    $U land46.py prep <level>
    python3 -I land46.py paint <level> <c> <complexity>      # one call, through oai.py
    $U land46.py measure <level> <c>                          # register, drift, road-in-band; writes measures.json
    $U land46.py measure <level> klein                        # the same measures on Klein's round 3 itself
"""
import json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-46"
R3 = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-43/r3"
STILLS = WORK / "stills"
CAM = json.loads((HERE / "cam.json").read_text())
EARTH = (-392.26, -299.25, 2)  # road-mask.ts's box origin and px per dp (g8l-43 land.py)
STREAM = (-454, -95, 1024 / 741)
SEND = (1024, 1920)

# l12_c0 was sent with "a muted grey-brown, not orange" (its .prompt.txt): its paths came out grey, so the rest ask for brown
PROMPT = (
    "Image 1 is the ground of a small village seen from above at an angle (an isometric view, the top of the picture "
    "is farther away): a grassy island bordered by a low stone rim, bare earth paths, a square of grey flagstones, a "
    "stream crossing the island, and fields and woods around it; the top of the picture is darkened by a dark "
    "vignette. Repaint this same ground as one hand-painted gouache illustration, the way a background painter of a "
    "Franco-Belgian comic would, keeping the layout exactly: every path, the stream, the flagstone square, the stone "
    "rim, the vegetable plots, every tree and every field stay exactly where they are, with the same course and the "
    "same width; nothing moves and nothing is added. "
    "The paths are trodden bare earth in a muted earth brown (desaturated raw umber and ochre), neither grey nor orange; their edges are irregular, the width swells "
    "and narrows a little inside its course, grass tufts bite into both edges, and the corners are worn round where "
    "feet cut across. The long main paths look more used, with bare earth and two faint ruts; the short side paths "
    "are narrower, with a little grass along their middle. A path is about one fortieth of the picture's width. "
    "The grass is a quiet desaturated olive green with gentle variety: a few paler worn patches, darker hollows in "
    "soft shade, a few tiny low flowers here and there; no repeated tuft, no stamped pattern. "
    "The stream is water you can see into, slate blue, darker in its middle and lighter at its edges, with a narrow "
    "bank of wet brown earth on each side, small grey pebbles, a few clumps of reeds, a little pale foam where it "
    "bends; it keeps its course and its width, about one fiftieth of the picture's width. "
    "Around the island the fields, hedges and woods are calm muted painted patches, lower in contrast and a little "
    "hazier than the island, so they stay behind it. "
    "One light from the upper left, soft shadows to the lower right. A limited desaturated palette: olive greens, "
    "grey-ochre earth, grey stone, slate water. Same camera, framing and scale, the same dark vignette at the top. "
    "Calm: no building, no house, no person, no animal, no cart, no fence, no prop, no text, no new object.")


def np_():
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    return np, Image, nd


def k_of(level):
    return 2.0  # --scale 2: 2 px per map dp at every level (the still's width is the cover's width x 2)


def wh(level):
    """The map box in the still: its width, and 775 of the phone's 412 x 915 dp in height (PHONE_AREA)."""
    from PIL import Image
    w = Image.open(STILLS / f"terrain-level-{level:02d}-day-x2.png").width
    return w, round(w * 775 / 412)


def to_screen(mask, box, level):
    """A map-space mask (origin box[0:2], box[2] px per dp) sampled at every screen pixel's map point."""
    np, _, _ = np_()
    c, k = CAM[str(level)]["cover"], k_of(level)
    W, H = wh(level)
    ys, xs = np.mgrid[0:H, 0:W]
    mx, my = c["x"] + (xs + 0.5) / k, c["y"] + (ys + 0.5) / k
    u, v = np.floor((mx - box[0]) * box[2]).astype(int), np.floor((my - box[1]) * box[2]).astype(int)
    ok = (u >= 0) & (v >= 0) & (u < mask.shape[1]) & (v < mask.shape[0])
    out = np.zeros((H, W), bool)
    out[ok] = mask[v[ok], u[ok]]
    return out


def bands(level):
    np, Image, _ = np_()
    rd = lambda f: np.asarray(Image.open(R3 / f)) > 0
    earth = to_screen(rd(f"road-{level}-earth.pgm"), EARTH, level)
    stone = to_screen(rd(f"road-{level}-stone.pgm"), EARTH, level)
    stream = np.zeros(earth.shape, bool)
    for i in range(4):
        stream |= to_screen(rd(f"stream-12-{i}.pgm"), STREAM, level)
    return earth, stone, stream


def terrain(level):
    from PIL import Image
    return Image.open(STILLS / f"terrain-level-{level:02d}-day-x2.png").convert("RGB").crop((0, 0) + wh(level))


def prep(level):
    WORK.mkdir(parents=True, exist_ok=True)
    terrain(level).resize(SEND, 1).save(WORK / f"in_l{level:02d}.png")  # 1 = LANCZOS
    # a check picture: the walked bands over the input, to see the camera mapping lands
    np, Image, _ = np_()
    a = np.asarray(terrain(level), float)
    e, s, st = bands(level)
    a[e] = a[e] * 0.4 + [255, 0, 0] * np.array(0.6)
    a[s] = a[s] * 0.4 + [0, 0, 255] * np.array(0.6)
    a[st] = a[st] * 0.4 + [0, 255, 255] * np.array(0.6)
    Image.fromarray(a.astype(np.uint8)).save(WORK / f"bands_l{level:02d}.png")


def paint(level, c, complexity):
    sys.path.insert(0, str(HERE))
    from oai import call
    out = WORK / f"l{level:02d}_c{c}.png"
    print(json.dumps(call(out, PROMPT, [WORK / f"in_l{level:02d}.png"], f"{SEND[0]}x{SEND[1]}", "high", complexity)))


def register(level, c):
    """The candidate warped onto the input frame (W x H), and the affine that did it."""
    import cv2
    np, Image, _ = np_()
    W, H = wh(level)
    ref = np.asarray(terrain(level).convert("L"), np.float32)
    cand = np.asarray(Image.open(WORK / f"l{level:02d}_c{c}.png").convert("RGB").resize((W, H), 1), np.float32)
    g = lambda a: cv2.GaussianBlur(a, (0, 0), 3)
    m = np.eye(2, 3, dtype=np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6)
    _, m = cv2.findTransformECC(g(ref), g(cv2.cvtColor(cand, cv2.COLOR_RGB2GRAY)), m, cv2.MOTION_AFFINE, crit, None, 5)
    warped = cv2.warpAffine(cand, m, (W, H), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    return np.clip(warped, 0, 255).astype(np.uint8), m


def roadish(a, earth, k):
    """land.py check's road colour, measured on screen: lighter than 90 % and warmer than half of the meadow."""
    np, _, nd = np_()
    a = a.astype(float)
    lum, warm = a @ [0.299, 0.587, 0.114], a[..., 0] - a[..., 2]
    meadow = ~nd.binary_dilation(earth, iterations=round(6 * k)) & (lum > 30)
    meadow[:300] = False  # the scrim
    return (lum > np.percentile(lum[meadow], 90)) & (warm > np.percentile(warm[meadow], 50)), meadow


def ridge(mask):
    """Centre lines: the local maxima of the distance to the mask's edge."""
    np, _, nd = np_()
    d = nd.distance_transform_edt(mask)
    return (d >= 1.5) & (d == nd.maximum_filter(d, 5))


def measure(level, c):
    np, Image, nd = np_()
    earth, stone, stream = bands(level)
    k = k_of(level)
    if c == "klein":
        a, m = np.asarray(terrain(level)), None
    else:
        a, m = register(level, c)
        Image.fromarray(a).save(WORK / f"l{level:02d}_c{c}.reg.png")
    road, meadow = roadish(a, earth, k)
    ref_road, _ = roadish(np.asarray(terrain(level)), earth, k)
    clean = lambda r: nd.binary_opening(r, iterations=2)
    # 1 dp of map = k px; the band's middle and a ring 1 to 3 band-widths out, as land.py check (2K and 6K px at K=4/dp)
    middle = nd.binary_erosion(earth, iterations=round(2 * k))
    ring = nd.binary_dilation(earth, iterations=round(6 * k)) & ~nd.binary_dilation(earth, iterations=round(2 * k))
    road_c = clean(road) & nd.binary_dilation(earth, iterations=round(6 * k))
    ref_c = clean(ref_road) & nd.binary_dilation(earth, iterations=round(6 * k))
    # centre-line drift: from Klein's painted road's centre line to the candidate's nearest road centre line, in map dp
    dist = nd.distance_transform_edt(~ridge(road_c)) / k
    pts = ridge(ref_c) & earth
    drift = dist[pts] if c != "klein" else np.zeros(1)
    out = {
        "middle_road": round(float(road[middle].mean()), 3),
        "ring_road": round(float(road[ring].mean()), 3),
        "outside_band_share": round(float((road_c & ~nd.binary_dilation(earth, iterations=round(1 * k))).sum()
                                          / max(1, road_c.sum())), 3),
        "centre_drift_dp_median": round(float(np.median(drift)), 2),
        "centre_drift_dp_p90": round(float(np.percentile(drift, 90)), 2),
    }
    if m is not None:
        sx, sy = float(np.hypot(m[0, 0], m[1, 0])), float(np.hypot(m[0, 1], m[1, 1]))
        out["register"] = {"scale_x": round(sx, 4), "scale_y": round(sy, 4),
                           "shift_dp": [round(float(m[0, 2]) / k, 1), round(float(m[1, 2]) / k, 1)]}
    mf = HERE / "measures.json"
    allm = json.loads(mf.read_text()) if mf.exists() else {}
    allm.setdefault(f"level-{level:02d}", {})[str(c)] = out
    mf.write_text(json.dumps(allm, indent=1, sort_keys=True) + "\n")
    print(json.dumps({f"level {level} {c}": out}))


if __name__ == "__main__":
    cmd, level = sys.argv[1], int(sys.argv[2])
    if cmd == "prep":
        prep(level)
    elif cmd == "paint":
        paint(level, int(sys.argv[3]), sys.argv[4])
    elif cmd == "measure":
        measure(level, sys.argv[3] if sys.argv[3] == "klein" else int(sys.argv[3]))
