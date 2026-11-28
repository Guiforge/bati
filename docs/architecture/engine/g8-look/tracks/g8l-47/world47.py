"""G8L-47: the land around the island repainted by OpenAI (gpt-image-2.6-sunburst) in the same hand as the island, one
painting per world variant (base for levels 1 to 3, t4-8, t9-12), each made at the variant's FIRST level, where the
island is smallest, so every piece of world any level of the variant shows was painted beside the island it meets.

Input: the land alone (land-box.ts, the painted forest left out so the trees are not painted twice under their
sprites) over the two middle rows of world tiles (x -930 to 841, y -852 to 1145 dp, every tile the island touches),
at 1 px per dp, its island replaced by the level's new land layer (land-lNN.webp under the day veil). The candidate is registered back (ECC affine), mapped to
the tiles' source colours by a per-channel fit over the world it repaints (render = recede + veil of the source),
graded (GRADE: a little quieter than the island), and blended into the six tile sources of the variant outside the
island, under a mask feathered 48 dp on all four sides and 16 dp off the island's edge (round 3's seam lesson).
`npm run content` re-derives .recul and .nuit.

    npx tsx <here>/land-box.ts <n> day -930 -852 1771 1997 1 <cache>/w<n>.render.png      (FOREST=0)
    $U world47.py prep <n>; $U world47.py paint <n> <c>; $U world47.py cut <n> <c>
"""
import json, pathlib, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-47"
SOL = ROOT / "assets/images/village/iso/sol"
BOX = (-930, -852, 1771, 1997)
K = 1
SEND = (1776, 2000)
TILE_DP = (591, 999)
TILES = {"terrain_10": (-930, -852), "terrain_11": (-340, -852), "terrain_12": (250, -852),
         "terrain_20": (-930, 146), "terrain_21": (-340, 146), "terrain_22": (250, 146)}
VARIANT = {1: "", 4: ".t4-8", 9: ".t9-12"}
FEATHER = 48
OFF_ISLAND = 16
GRADE = {"sat": 0.85, "value": 0.97, "contrast": 0.9}

PROMPT = (
    "Image 1 is the countryside around a small village seen from above at an angle (an isometric view, the top of the "
    "picture is farther away): in the middle a grassy island with earth paths and a stream, bordered by a low stone "
    "rim; all around it fields, meadows, hedges and the stream. Repaint ONLY the land around the island as one "
    "hand-painted gouache illustration, the way a background painter of a Franco-Belgian comic would, in the same "
    "hand as the island: a patchwork of calm fields in muted ochre, olive and khaki with soft furrows, each field edged "
    "by a low dark green hedgerow, rough meadow between them, the stream with its banks keeping its course, and two "
    "or three narrow farm tracks between the fields that stay behind the island and never run onto it. The fields "
    "keep about the layout and the sizes they have in image 1. The bottom of the picture is calm: plain meadow and "
    "soft field edges, nothing that catches the eye. Everything around the island is lower in contrast, a little "
    "darker and hazier than the island, so it stays behind it. Keep the island in the middle exactly as it is. "
    "One light from the upper left. A limited desaturated palette: olive greens, grey-ochre earth, khaki, slate water. "
    "Same camera, framing and scale, and no dark border around the picture. Calm: no building, no house, no tree standing alone in a field, no person, no "
    "animal, no cart, no fence, no prop, no text.")

# levels 1 to 3: the village is a clearing in a wood (the forest sprites stand on this ground); fields come at 4
PROMPT_WOOD = (
    "Image 1 is the land around a small village clearing seen from above at an angle (an isometric view, the top of "
    "the picture is farther away): in the middle a small grassy clearing with earth paths and a stream; all around it "
    "the floor of a wood, darker mossy patches where the trees stand and paler grassy glades between them, a stream and "
    "two old tracks. Repaint ONLY the land around the clearing as one hand-painted gouache illustration, the way a "
    "background painter of a Franco-Belgian comic would: the dark patches become shaded woodland floor of moss, fern "
    "and fallen leaves in deep olive and umber, the pale areas soft rough meadow and glades in muted khaki, the stream "
    "keeps its course with its banks, the tracks stay where they are and never run onto the clearing. Every patch "
    "keeps its place and its size: this ground lies under trees that are drawn later, so paint no tree, no trunk and "
    "no canopy. The bottom of the picture is calm. Everything around the clearing is lower in contrast and a little "
    "darker than it. Keep the clearing in the middle exactly as it is, and no dark border around the picture. "
    "One light from the upper left. A limited desaturated palette. Same camera, framing and scale. No building, no "
    "field, no person, no animal, no fence, no prop, no text.")


def np_():
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    return np, Image, nd


def wh():
    return BOX[2] * K, BOX[3] * K


def land(n):
    """The level's new land layer (land-lNN.webp, stored colours, straight RGBA) over the box at K, floats."""
    np, Image, _ = np_()
    L = Image.open(ROOT / f"content/village/paint/ground/land-l{n:02d}.webp").convert("RGBA").resize((1156 * K, 748 * K), Image.BOX)
    out = np.zeros((wh()[1], wh()[0], 4))
    x0, y0 = (-638 - BOX[0]) * K, (-230 - BOX[1]) * K
    out[y0 : y0 + 748 * K, x0 : x0 + 1156 * K] = np.asarray(L, float)
    return out


def island(n):
    """The level's ground alpha over the box (0 to 1) and the paint mask: away from the island, feathered at the box."""
    np, _, nd = np_()
    a = land(n)[..., 3] / 255
    on = a > 0.02
    away = nd.distance_transform_edt(~on) / K
    m = np.clip((away - 2) / OFF_ISLAND, 0, 1)
    ys, xs = np.mgrid[0 : wh()[1], 0 : wh()[0]] / K
    e = np.clip(np.minimum.reduce([xs, BOX[2] - xs, ys, BOX[3] - ys]) / FEATHER, 0, 1)
    return a, m * e * e * (3 - 2 * e)


def prep(n):
    """The world render with the island replaced by the new land as the day veil shows it (no bake needed)."""
    np, Image, _ = np_()
    r = np.asarray(Image.open(WORK / f"w{n}.render.png").convert("RGB").resize(wh(), Image.LANCZOS), float)
    L = land(n)
    a = L[..., 3:4] / 255
    seen = L[..., :3] * (1 - 0.2948) + np.array([242, 226, 180.0]) * 0.2948
    h = Image.fromarray(np.clip(seen * a + r * (1 - a), 0, 255).astype(np.uint8))
    h.save(WORK / f"whint_l{n:02d}.png")
    h.resize(SEND, Image.LANCZOS).save(WORK / f"win_l{n:02d}.png")
    print("prep world", n)


def paint(n, c, complexity="low"):
    sys.path.insert(0, str(HERE))
    from land47 import call
    out = WORK / f"w{n:02d}_c{c}.png"
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    t = time.time()
    res = call(out, PROMPT_WOOD if n < 4 else PROMPT, [WORK / f"win_l{n:02d}.png"], f"{SEND[0]}x{SEND[1]}", "high", complexity)
    print(json.dumps({"world": n, "c": c, "seconds": round(time.time() - t), "cost": res.get("cost")}))


def register(n, c):
    import cv2
    np, Image, _ = np_()
    W, H = wh()
    ref = np.asarray(Image.open(WORK / f"whint_l{n:02d}.png").convert("L"), np.float32)
    cand = np.asarray(Image.open(WORK / f"w{n:02d}_c{c}.png").convert("RGB").resize((W, H), Image.LANCZOS), np.float32)
    g = lambda a: cv2.GaussianBlur(a, (0, 0), 3)
    m = np.eye(2, 3, dtype=np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6)
    _, m = cv2.findTransformECC(g(ref), g(cv2.cvtColor(cand, cv2.COLOR_RGB2GRAY)), m, cv2.MOTION_AFFINE, crit, None, 5)
    w = cv2.warpAffine(cand, m, (W, H), flags=cv2.INTER_LANCZOS4 + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    print(json.dumps({"world": n, "c": c, "scale": [round(float(np.hypot(m[0, 0], m[1, 0])), 4),
                      round(float(np.hypot(m[0, 1], m[1, 1])), 4)], "shift_dp": [round(float(m[0, 2]) / K, 1),
                      round(float(m[1, 2]) / K, 1)]}))
    return np.clip(w, 0, 255)


def cut(n, c):
    np, Image, nd = np_()
    variant = VARIANT[n]
    _, m = island(n)
    r = np.asarray(Image.open(WORK / f"whint_l{n:02d}.png").convert("RGB"), float)
    cand = register(n, c)
    Image.fromarray(cand.astype(np.uint8)).save(WORK / f"w{n:02d}_c{c}.reg.png")
    tiles = {t: np.asarray(Image.open(SOL / f"{t}{variant}.webp").convert("RGB"), float) for t in TILES}
    bx, by, bw, bh = BOX
    H, W = m.shape
    ys, xs = np.mgrid[0:H, 0:W]
    mx, my = bx + (xs + 0.5) / K, by + (ys + 0.5) / K
    src = np.zeros_like(r)
    for t, (tx, ty) in TILES.items():
        img = tiles[t]
        sel = (mx >= tx) & (mx < tx + TILE_DP[0]) & (my >= ty) & (my < ty + TILE_DP[1])
        u = np.clip(((mx - tx) / TILE_DP[0] * img.shape[1]).astype(int), 0, img.shape[1] - 1)
        v = np.clip(((my - ty) / TILE_DP[1] * img.shape[0]).astype(int), 0, img.shape[0] - 1)
        src[sel] = img[v[sel], u[sel]]
    fit = m > 0.5
    out = np.empty_like(cand)
    for ch in range(3):
        p, q = np.linalg.lstsq(np.vstack([r[fit][:, ch], np.ones(fit.sum())]).T, src[fit][:, ch], rcond=None)[0]
        out[..., ch] = p * cand[..., ch] + q
    mean = nd.gaussian_filter(out, (20 * K, 20 * K, 0))
    out = mean + (out - mean) * GRADE["contrast"]
    y = (out @ [0.299, 0.587, 0.114])[..., None]
    out = (y + (out - y) * GRADE["sat"]) * GRADE["value"]
    for t, (tx, ty) in TILES.items():
        img = tiles[t].copy()
        th, tw = img.shape[:2]
        kx, ky = tw / TILE_DP[0], th / TILE_DP[1]
        py, px = np.mgrid[0:th, 0:tw]
        dx, dy = tx + (px + 0.5) / kx, ty + (py + 0.5) / ky
        i = np.clip(((dy - by) * K).astype(int), 0, H - 1)
        j = np.clip(((dx - bx) * K).astype(int), 0, W - 1)
        # bilinear would be kinder; the painting is upscaled ~2x into the tile, so smooth it a little first
        w = m[i, j][..., None]
        o = nd.gaussian_filter(out, (0.6, 0.6, 0))[i, j]
        img = img * (1 - w) + o * w
        Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(SOL / f"{t}{variant}.webp", "WEBP", quality=86, method=6)
        print("wrote", f"{t}{variant}.webp")
    led = ROOT / "scripts/provenance.json"
    prov = json.loads(led.read_text())
    tag = "; G8L-47 (docs/architecture/engine/g8-look/tracks/g8l-47/world47.py)"
    for t in TILES:
        key = f"assets/images/village/iso/sol/{t}{variant}.webp"
        prov[key]["how"] = prov[key]["how"].split(tag)[0] + (
            f"{tag}: the land around the island at level {n} repainted in context by OpenAI gpt-image-2.6-sunburst "
            f"(candidate {c}, quality high, complexity low, prompt PROMPT there), registered back, fitted to the tile's "
            "colours, quieter, blended outside the island under a mask feathered 48 dp at the box and 16 dp off the "
            "island, WebP q86")
        prov[key]["model"] = prov[key]["model"].split(" + ")[0] + " + OpenAI gpt-image-2.6-sunburst (G8L-47)"
    led.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, n = sys.argv[1], int(sys.argv[2])
    {"prep": lambda: prep(n), "paint": lambda: paint(n, int(sys.argv[3]), *sys.argv[4:]),
     "cut": lambda: cut(n, int(sys.argv[3]))}[cmd]()
