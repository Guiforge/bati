"""G8L-84 on the island's land (content/village/paint/ground/land-lNN.webp, 2 px per dp over AREA), over G8L-80's
land80.py (itself over land76's street rule):

    tourney (9 on)  a tournament ground on the meadow east of the town, right of the quarry and above the dragon's
                    lair, at the wood's edge: a fenced tilting list, low pavilions, pennants, a worn path down to the
                    east gate's road (TOURNEY, one crop edit on level 9's land, laid under its feathered polygon)
    gravel (5 on)   G8L-80's worn gravel at GRAVEL_DIM (half-way between wave 17's 1.0 and wave 18's 0.85), with
                    light pebbles scattered in it and a thin irregular line of edge stones (PEBBLES, one repaint of
                    the gravel streets crop), so the 4 -> 5 step reads as a material
    heart (4 on)    the heart's lawn (HEART) HEART_DARK darker, its local contrast x HEART_TUFT (tufts, damp patches),
                    a ragged worn strip where the lawn meets the rampart on screen, one beaten path from the square
                    toward the corner; procedural (no model: the OpenAI account ran out of credit after three calls),
                    the same at every level 4 to 12
    flags (10 on)   each slab its own value and warmth (SLAB_TINT, slabs found between the joints), the joints' depth
                    varied along a noise (JOINT_VAR); procedural
    star (12)       the painted star redrawn in dark stone (STAR_DARK) on the slabs inside the red ring lifted
                    STAR_SLAB, its diagonals (the iso axes, toward the streets) lengthened to the ring; procedural

    U=/tmp/g8l80/py/run
    $U land84.py spot prep|paint|keep tourney [<c>]
    $U land84.py spot gravel|gravel-keep x <c>
    $U land84.py apply            # every level from wave 16's land (land80's sources), in place
    $U land84.py prov
"""
import json, pathlib, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common84 as C84  # noqa: E402
import land80 as L80  # noqa: E402

C, WORK, L76 = C84.C, C84.WORK, L80.L76
NOTHING = ("Plain cloth only, aucun animal ni emblème, tissu uni: no crest, no animal, no emblem, no badge, no "
           "stripe, no sign, no text, no border.")
STYLE = ("Same camera, scale, framing and soft light from the upper left; the same muted, low-contrast palette; "
         "hand-painted gouache in the manner of a Franco-Belgian comic background, seen from above at an angle "
         "(isometric), everything small and far away.")

# dp polygons
TOURNEY = [(254, 30), (296, 16), (342, 36), (344, 122), (322, 128), (300, 104), (262, 90)]
TOURNEY_PATH = [(318, 124), (324, 170), (322, 230), (316, 290), (300, 312)]  # down to the east gate's road

SPOTS = {  # crop (x, y, w, h dp) on the land, model size, the level whose land is the context
    "tourney": ((176, -24, 192, 352), (1024, 1872), 9),
    # blocked on paint credits (HTTP 429 credit_balance_exhausted, unbilled): the heart's props; once l_heart.png is
    # kept, apply lays it where it differs from its input inside HEART at every level 4 to 12
    "heart": ((-200, 220, 400, 240), (1536, 928), 12),
}
HEART = [(-160, 300), (-60, 290), (24, 330), (110, 300), (160, 330), (140, 380), (24, 420), (-120, 360)]
# dp: the lawn between the square, its avenues and the rampart's corner
PROMPTS = {
    "tourney": (
        "Image 1 is a green meadow just outside a small walled town, seen from above at an angle, running out to a dark "
        "wood on the right. In the upper right part of the picture, on the plain pale washed patch of meadow at the "
        "wood's edge, the town has laid out a small tournament ground: one long fenced tilting list running "
        "diagonally from upper left to lower right (two parallel low wooden rails with a tilt barrier down its middle, "
        "the sand inside it trodden pale ochre and scuffed by hooves), two low square pavilions at its upper end and one "
        "at its lower right corner, each a simple tent of plain cloth in faded madder red or warm cream with a short "
        "peaked roof, no taller than it is wide; a row of six or seven thin wooden poles along the list's upper rail, "
        "each flying a small plain pennant in faded red, ochre or slate blue; a wooden bench stand, a few hay bales, a "
        "weapon rack. A worn earth path leaves the list's lower right corner and runs down along the wood's edge to "
        "the paved road at the bottom. Everything is low and flat on the ground, simpler and less detailed than "
        "the town's buildings: no tower, no house, no gate, no roofed building, no person, no horse. " + NOTHING + " "
        "Everything outside the pale washed patch and the path stays exactly as it is: the grass, the stream, the "
        "paved streets, the wood, the stones. " + STYLE),
    "heart": (
        "Image 1 is the heart of a small walled town seen from above at an angle: a round paved square with a star, "
        "paved streets leaving it, and a patch of lawn below the square, between the two lower streets; the town's "
        "rampart runs just below the bottom edge of the picture. On the lawn below the square, add three small low "
        "things that belong there, each with a short soft shadow toward the lower right: a plain wooden bench left of "
        "the beaten path, a long stone water trough right of the path, and a small stack of split logs further right. "
        "They are small, plain and low, simpler than any building. Nothing else changes: every street, the square, "
        "the star, the path and the grass stay exactly as they are. No person, no animal, no flag, no banner. " + STYLE),
}

GRAVEL_DIM = 0.925  # half-way between wave 17's gravel value (land76's, 1.0) and wave 18's (G8L-80's 0.85)
PEBBLES = (
    "Image 1 is the ground of a village seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: grass, a stream, and paths of beaten earth. The "
    "villagers have surfaced their paths with gravel, years ago: every beaten-earth path becomes an old country road of "
    "packed grey-brown gravel and grit, a mid value between pale sand and dark earth, never cream, never white, never "
    "mud-brown; many small light grey pebbles scattered unevenly all over it, catching the light, so it reads clearly "
    "as stones and not as earth; two faint wheel ruts. Along both edges, a thin irregular line of pale grey edge stones "
    "of different sizes, set close but unevenly, some sunk or missing, grass tufts and clover creeping between them, "
    "so each road has a visible, broken, hand-laid border. Every path keeps its course, its width and its junctions. "
    "Keep the grass, the stream, the stone banks and everything else exactly as it is. Same camera, scale, framing and "
    "soft light from the upper left; muted, low-contrast palette. No building, no person, no object, no outline, no "
    "text.")


def px(p):
    return C.px(*p)


def poly(polys):
    im = Image.new("L", (C.W, C.H), 0)
    d = ImageDraw.Draw(im)
    for pg in polys:
        d.polygon([px(p) for p in pg], fill=255)
    return np.asarray(im) > 127


def line(pts, half):
    im = Image.new("L", (C.W, C.H), 0)
    ImageDraw.Draw(im).line([px(p) for p in pts], fill=255, width=int(2 * half * C.K), joint="curve")
    return np.asarray(im) > 127


def ctx(n):
    """Level n's land as it ships now, over its world tiles (land px)."""
    comp, o = C.composite(n, 2)
    x0, y0 = (C.AREA[0] - o[0]) * 2, (C.AREA[1] - o[1]) * 2
    return comp[y0 : y0 + C.H, x0 : x0 + C.W]


def box(name):
    (x, y, w, h), _, _ = SPOTS[name]
    return slice((y - C.AREA[1]) * C.K, (y - C.AREA[1] + h) * C.K), slice((x - C.AREA[0]) * C.K, (x - C.AREA[0] + w) * C.K)


def wash(img, m, col, k=0.8):
    s = np.clip(nd.gaussian_filter(m.astype(float), 2 * C.K), 0, 1)[..., None] * k
    return img * (1 - s) + np.array(col, float) * s


def tourney_mask():
    return poly([TOURNEY]) | line(TOURNEY_PATH, 4)


def hint(name):
    img = ctx(SPOTS[name][2])
    if name == "tourney":
        img = wash(img, poly([TOURNEY]), (128, 132, 88), 0.75)
        img = wash(img, line(TOURNEY_PATH, 3), (120, 108, 80), 0.6)
    return img


def spot_prep(name):
    ys, xs = box(name)
    c = np.clip(hint(name)[ys, xs], 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"l_{name}_hint.png")
    Image.fromarray(c).resize(SPOTS[name][1], Image.LANCZOS).save(WORK / f"l_{name}_in.png")
    print("spot prep", name, c.shape)


def spot_keep(name, c):
    ref = np.asarray(Image.open(WORK / f"l_{name}_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"l_{name}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = L76.P.register(ref, cand)
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"l_{name}.png")
    print("kept", name, c, "mean diff", np.round(np.abs(cand - ref).mean(), 2))


def edit_full(name):
    ys, xs = box(name)
    out = np.zeros((C.H, C.W, 3))
    e = np.asarray(Image.open(WORK / f"l_{name}.png").convert("RGB"), float)
    out[ys, xs] = e[: out[ys, xs].shape[0], : out[ys, xs].shape[1]]
    inside = np.zeros((C.H, C.W), bool)
    inside[ys, xs] = True
    return out, inside


def paste(rgb, name, m, f=4):
    """The kept edit on rgb under mask m, feathered f dp, its colour fitted on a ring round the mask (land76's paste)."""
    full, inside = edit_full(name)
    m = m & nd.binary_erosion(inside, iterations=4)
    ring = nd.binary_dilation(m, iterations=8 * C.K) & ~m & inside
    full += (rgb[ring].mean(0) - full[ring].mean(0))[None, None, :] * 0.8
    s = np.clip(nd.gaussian_filter(nd.binary_dilation(m, iterations=f * C.K // 2).astype(float), f * C.K / 2), 0, 1)
    s = (s * inside)[..., None]
    return rgb * (1 - s) + full * s


def changed(name, thresh=36, open_=1, close=3):
    """Where the kept edit differs from its hint (land px), opened and closed: the things painted, not the wash."""
    ys, xs = box(name)
    e = np.asarray(Image.open(WORK / f"l_{name}.png").convert("RGB"), float)
    h = np.asarray(Image.open(WORK / f"l_{name}_hint.png").convert("RGB"), float)
    d = nd.gaussian_filter(np.abs(e - h).sum(-1), 1.5 * C.K) > thresh
    m = np.zeros((C.H, C.W), bool)
    m[ys, xs] = nd.binary_closing(nd.binary_opening(d, iterations=open_ * C.K), iterations=close * C.K)
    return m


TOURNEY_SCALE, TOURNEY_SHIFT = 1.3, (-8, -2)  # the list and its pavilions grown about their centroid, moved (dp):
# the first in-game still showed them half past the opening frame's right edge (x 322 dp at level 9) and small
TOURNEY_LIFT, TOURNEY_SAT = 1.12, 1.2  # its value and saturation, against the wood's shade band it sits in


def tourney(rgb):
    """The tournament ground as painted, where the edit differs from its input: the path in place, the list and its
    pavilions grown TOURNEY_SCALE about their centroid and moved TOURNEY_SHIFT, lifted against the shade."""
    full, inside = edit_full("tourney")
    m = changed("tourney") & nd.binary_dilation(tourney_mask(), iterations=6 * C.K) & nd.binary_erosion(inside, iterations=4)
    ring = nd.binary_dilation(m, iterations=8 * C.K) & ~m & inside
    full += (rgb[ring].mean(0) - full[ring].mean(0))[None, None, :] * 0.8
    yy = np.arange(C.H)[:, None] / C.K + C.AREA[1]
    path = m & (yy > 118) & line(TOURNEY_PATH, 6)
    lst = m & ~path
    ys, xs = np.nonzero(lst)
    cy, cx = ys.mean(), xs.mean()
    sc, (dx, dy) = TOURNEY_SCALE, TOURNEY_SHIFT
    # output px p -> input px (p - c - shift) / sc + c
    mat = np.diag([1 / sc, 1 / sc])
    off = np.array([cy, cx]) - (np.array([cy, cx]) + np.array([dy, dx]) * C.K) / sc
    warp = lambda a, o=1: nd.affine_transform(a, mat, offset=off, order=o)
    big = np.dstack([warp(full[..., k]) for k in range(3)])
    lm = warp(lst.astype(float), 1) > 0.5
    grey = big.mean(-1, keepdims=True)
    warm = np.clip((big[..., :1] - big[..., 1:2] + 8) / 20, 0, 1)  # sand, cloth, wood: not the grass round them
    big = big * (1 - warm) + (grey + (big - grey) * TOURNEY_SAT) * TOURNEY_LIFT * warm
    out = rgb.copy()
    for e, mm in ((full, path), (big, lm)):
        k = np.clip(nd.gaussian_filter(nd.binary_dilation(mm, iterations=C.K).astype(float), 3 * C.K), 0, 1)[..., None]
        out = out * (1 - k) + e * k
    return out


SLAB_TINT, SLAB_SEED = 0.07, 84  # each flagstone's value +- SLAB_TINT (one draw per slab), warm/cool +- a third of it
JOINT_VAR = 0.6  # the joints' depth varies 1 +- JOINT_VAR along a 6 dp noise: some joints deep, some worn shallow
STAR_DARK = 24.0  # the dark arms' value (the heart's day grade lifts the darks a lot: 50 read as a faint grey)
STAR_SLAB = 1.1  # the slabs inside the red ring lifted, so the dark star reads on light stone


def slabs(f):
    """Per-slab tint and uneven joints on a flagstone crop (pave55's crop px): slabs are the connected light regions
    between the joints (a 1.5 px high-pass), each drawn its own value and warmth."""
    rng = np.random.default_rng(SLAB_SEED)
    lum = f.mean(-1)
    hp = lum - nd.gaussian_filter(lum, 3)
    lab, k = nd.label(nd.binary_erosion(hp > -4, iterations=1))
    v = np.concatenate([[0], rng.uniform(-1, 1, k)])
    w = np.concatenate([[0], rng.uniform(-1, 1, k)])
    grow = nd.grey_dilation(lab, size=3)  # the joints take a neighbour's tint, softened
    gv, gw = v[grow], w[grow]
    tint = 1 + SLAB_TINT * gv
    warm = SLAB_TINT / 3 * gw
    out = f * tint[..., None] * np.array([1, 1, 1]) + np.dstack([warm, 0 * warm, -warm]) * lum[..., None]
    rr = np.random.default_rng(SLAB_SEED + 1).standard_normal((f.shape[0] // 6 + 1, f.shape[1] // 6 + 1))
    nz = np.asarray(Image.fromarray(nd.gaussian_filter(rr, 2).astype(np.float32)).resize((f.shape[1], f.shape[0]),
                    Image.BILINEAR))
    nz = nz / (np.abs(nz).max() + 1e-6)
    joint = np.minimum(hp, 0)[..., None]
    return out + joint * JOINT_VAR * nz[..., None]


STAR_C = (-10.7, -11.0)  # px: the painted star's centre against the square's (read on sq_c0.fit)
# px from STAR_C: the campfire's yard covers the square's middle, so the arms cross the visible ring; the diagonals
# (the iso axes) run on into the four streets, the others stop on the ring's outer edge
STAR_TIPS = [(158, 0), (180, 104), (0, 98), (-180, 104), (-158, 0), (-180, -104), (0, -98), (180, -104)]
STAR_VALLEY = 0.36  # of the mean tip radius, between two tips


def star_geo(shape, c):
    """The dark star (crop px, square centre c): the painted star's eight arms, its diagonals (the iso axes, toward the
    avenues) lengthened to the red ring, drawn crisp."""
    o = (c[0] + STAR_C[0], c[1] + STAR_C[1])
    rv = STAR_VALLEY * np.mean([np.hypot(*t) for t in STAR_TIPS])
    pts = []
    for i, (x, y) in enumerate(STAR_TIPS):
        pts.append((o[0] + x, o[1] + y))
        a = np.arctan2(y, x) + np.pi / 8
        pts.append((o[0] + rv * np.cos(a), o[1] + rv * np.sin(a) * 0.7))
    im = Image.new("L", (shape[1] * 4, shape[0] * 4), 0)
    ImageDraw.Draw(im).polygon([(4 * x, 4 * y) for x, y in pts], fill=255)
    return np.asarray(im.resize((shape[1], shape[0]), Image.LANCZOS), float) / 255


def star84(f):
    """The star square's crop: the painted slabs inside the red ring lifted STAR_SLAB, the star in dark stone."""
    P = L76.P
    cx, cy = C.px(*P.SQUARE_C)
    c = (cx - P.CX, cy - P.CY)
    yy, xx = np.mgrid[: f.shape[0], : f.shape[1]]
    o = (c[0] + STAR_C[0], c[1] + STAR_C[1])
    disc = nd.gaussian_filter((((xx - o[0]) / 108) ** 2 + ((yy - o[1]) / 66) ** 2 <= 1).astype(float), 2)[..., None]
    base = f * (1 + (STAR_SLAB - 1) * disc)
    return base


def star_layer(f):
    """(dark stone, alpha) on the star square's crop: the star's arms over the ring and into the streets."""
    P = L76.P
    cx, cy = C.px(*P.SQUARE_C)
    m = star_geo(f.shape[:2], (cx - P.CX, cy - P.CY))[..., None]
    lum = f.mean(-1, keepdims=True)
    dark = (STAR_DARK + (lum - nd.gaussian_filter(lum, (6, 6, 0))) * 0.6) * np.array([1.04, 1.0, 0.96])
    edge = np.clip(nd.gaussian_filter(m, 0.7) - nd.grey_erosion(m[..., 0], size=3)[..., None], 0, 1)
    return dark + edge * 30 / np.maximum(m, 0.05), m  # a thin light bevel on the arms' edges


HEART_DARK, HEART_TUFT = 0.85, 1.6  # the heart lawn's value, and its local contrast over 3 dp (tufts, damp patches)
HEART_PATH = [(24, 332), (22, 352), (25, 376)]  # dp: one beaten path from the square's lower rim toward the corner
WALL_SEEN = [(-150, 325), (24, 412), (130, 360)]  # dp: the rampart's foot line moved up by its height on screen (30 dp):
WEAR = (4, 12)  # the visible lawn's last strip before the wall, worn this far (dp, from ... to) above that line


def noise2(seed, sigma_px):
    r = np.random.default_rng(seed).standard_normal((C.H // 4, C.W // 4))
    r = nd.gaussian_filter(r, sigma_px / 4)
    r = r / (np.abs(r).max() + 1e-9)
    return np.asarray(Image.fromarray(r.astype(np.float32)).resize((C.W, C.H), Image.BILINEAR))


def heart_lawn(rgb, lawn_s):
    """The heart's lawn (HEART, where the lawn is laid): darker, tuftier, worn along the wall, one beaten path.
    Procedural: the same at every level 4 to 12, nothing level-tied."""
    zone = np.clip(nd.gaussian_filter(poly([HEART]).astype(float), 4 * C.K), 0, 1)[..., None] * lawn_s
    lum = rgb.mean(-1, keepdims=True)
    loc = nd.gaussian_filter(rgb, (3 * C.K, 3 * C.K, 0))
    out = (loc + (rgb - loc) * HEART_TUFT) * HEART_DARK
    nz = noise2(841, 6 * C.K)[..., None]
    earth = np.array([92.0, 78.0, 56.0]) + (lum - lum.mean()) * 0.5
    # the wear: a ragged strip above the seen line of the wall
    yy = np.arange(C.H)[:, None] / C.K + C.AREA[1]
    xx = np.arange(C.W)[None, :] / C.K + C.AREA[0]
    seen = np.interp(xx, [p[0] for p in WALL_SEEN], [p[1] for p in WALL_SEEN])
    up = seen - yy  # dp above the line
    wear = np.clip((up - WEAR[0]) / 3, 0, 1) * np.clip((WEAR[1] - up) / 4, 0, 1)
    wear = (wear[..., None] * np.clip(0.55 + nz * 0.8, 0, 1))
    out = out * (1 - wear * 0.8) + earth * wear * 0.8
    path = nd.gaussian_filter(line(HEART_PATH, 3).astype(float), C.K)[..., None]
    path = path * np.clip(0.85 + nz * 0.4, 0, 1)
    out = out * (1 - path * 0.9) + earth * 1.1 * path * 0.9
    return rgb * (1 - zone) + out * zone


BROOK_BOX, BROOK_LIFT = (150, -130, 190, 90), 1.3  # dp: the brook's stretch below the druid grove and the wizard
# tower, under their cast shadows from 5 on, where it nearly vanished (hero 4 -> 5); its water lifted there


def brook_lift(rgb):
    x, y, w, h = BROOK_BOX
    box = np.zeros((C.H, C.W))
    (x0, y0), (x1, y1) = C.px(x, y), C.px(x + w, y + h)
    box[y0:y1, x0:x1] = 1
    k = (nd.gaussian_filter(box, 8 * C.K) * nd.gaussian_filter(L76.stream().astype(float), C.K))[..., None]
    grey = rgb.mean(-1, keepdims=True)
    lifted = (grey + (rgb - grey) * 1.15) * BROOK_LIFT
    return rgb * (1 - k) + lifted * k


def apply():
    """land80.apply, with this task's changes (see the module's docstring)."""
    P, P62, W66 = L76.P, L76.P62, L76.W66
    W80 = L80.WORK
    gravel = L76.full_of(np.asarray(Image.open(WORK / "gravel.fit.png").convert("RGB"), float), L76.SC)
    old = L76.full_of(np.asarray(Image.open(W80 / "gravel76.fit.png").convert("RGB"), float), L76.SC)
    cob = L76.full_of(np.asarray(Image.open(P.WORK / "pave_c0.fit.png").convert("RGB"), float), (P.CX, P.CY, P.CW, P.CH))
    flags = L76.full_of(slabs(L80.flagged(np.asarray(Image.open(W80 / "flags.fit.png").convert("RGB"), float))),
                        (P.CX, P.CY, P.CW, P.CH))
    sq = slabs(np.asarray(Image.open(W66.WORK / "sq_c0.fit.png").convert("RGB"), float))
    star = L76.full_of(star84(sq), (P.CX, P.CY, P.CW, P.CH))
    sd, sa = star_layer(sq)
    star_dark = L76.full_of(sd, (P.CX, P.CY, P.CW, P.CH))
    star_a = L76.full_of(np.repeat(sa, 3, -1), (P.CX, P.CY, P.CW, P.CH))[..., :1]
    lawn = np.asarray(Image.open(W80 / "lawn.fit.png").convert("RGB"), float)
    g8 = L76.lawn_mask(8) > 0.5
    lawn = (lawn - lawn[g8].mean(0)) * 0.9 + np.array(L76.LAWN_MEAN)
    grey = lawn.mean(-1, keepdims=True)
    lawn = grey + (lawn - grey) * L80.LAWN_SAT
    mu = lawn[g8].mean(0)
    lawn = mu + (lawn - mu) * L80.LAWN_SPREAD
    b9 = nd.binary_erosion(C.band(9), iterations=3)
    old += (C.orig(9)[..., :3][b9].mean(0) - old[b9].mean(0)) * L76.GRAVEL_PULL
    gravel += old[b9].mean(0) * GRAVEL_DIM - gravel[b9].mean(0)
    nz = L80.noise(80, 25)
    sq = L76.grow(P.square(), 3)
    avenue = P62.masks()[12]
    H = L76.heart()
    for n in range(1, 13):
        L = C.orig(n)
        rgb, al = L[..., :3].copy(), L[..., 3:4]
        opaque = al[..., 0] > 250
        if n >= 4:
            s = L76.lawn_mask(n)[..., None]
            rgb = rgb * (1 - s) + lawn * s
            rgb = heart_lawn(rgb, s)
        lay = []
        if n >= 5:
            b = L80.gravel_band(n, nz)
            lay.append((gravel, b & ~H if n >= 7 else b))
        if n >= 7:
            lay.append((cob, (L76.grow(C.band(n), 3) & H) | sq))
        if n >= 10:
            lay.append((flags, (avenue if n == 10 else L76.grow(C.band(n), 3) & H) | sq))
        if n == 12:
            lay.append((star, avenue))
        for paint_, m in lay:
            s = L76.soft(m & opaque)[..., None]
            rgb = rgb * (1 - s) + paint_ * s
        if n == 12:
            k = star_a * L76.soft((avenue | (L76.grow(C.band(n), 3) & H) | sq) & opaque)[..., None]  # paving only
            rgb = rgb * (1 - k) + star_dark * k
        rgb = L80.lift_beds(rgb, L)
        rgb = L80.head(rgb, L)
        rgb = L80.stone(rgb, L)
        if n >= 4 and (WORK / "l_heart.png").exists():  # blocked on paint credits until kept
            rgb = paste(rgb, "heart", changed("heart") & poly([HEART]), 2)
        if n >= 5:
            rgb = brook_lift(rgb)
        if n >= 9:
            rgb = tourney(rgb)
        C.save(n, rgb, al)
        print("land", n, [round(float(m.mean()), 4) for _, m in lay])


def prov():
    pp = C.GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-84 (docs/architecture/engine/g8-look/tracks/g8l-84/land84.py):"
    for n in range(1, 13):
        e = p[f"land-l{n:02d}.webp"]
        how = []
        if n >= 4:
            how.append(f"the heart's lawn at {HEART_DARK} of its value, its local contrast x{HEART_TUFT}, a worn strip "
                       "along the rampart and one beaten path, procedural")
        if n >= 5:
            how.append("the streets' gravel from one OpenAI gpt-image-2.6-sunburst repaint (prompt PEBBLES there: light "
                       f"pebbles, a thin irregular line of edge stones) at {GRAVEL_DIM} of land76's value")
        if n >= 9:
            how.append("a tournament ground east of the town (one OpenAI gpt-image-2.6-sunburst crop edit of level 9's "
                       "land, prompt tourney there), laid where it differs from its input, feathered 2 dp")
        if n >= 10:
            how.append(f"each flagstone its own tint (+-{SLAB_TINT}), the joints' depth varied")
        if n == 12:
            how.append(f"the star redrawn in dark stone ({STAR_DARK}) on slabs lifted x{STAR_SLAB}")
        if not how:
            continue
        e["how"] = e["how"].split(tag)[0] + tag + " " + "; ".join(how)
        if n >= 5 and "G8L-84" not in e.get("model", ""):
            e["model"] = e.get("model", "") + " + OpenAI gpt-image-2.6-sunburst (G8L-84)"
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "spot":
        n = a[2]
        {"prep": lambda: spot_prep(n),
         "paint": lambda: C84.call(WORK / f"l_{n}_c{a[3]}.png", PROMPTS[n], WORK / f"l_{n}_in.png", SPOTS[n][1]),
         "gravel-keep": lambda: L80.keep.__globals__.update(WORK=WORK) or L80.keep("gravel", int(a[3])),
         "gravel": lambda: C84.call(WORK / f"gravel_c{a[3]}.png", PEBBLES, WORK / "gravel_in.png", L80.GSEND),
         "keep": lambda: spot_keep(n, int(a[3]))}[a[1]]()
    else:
        {"apply": apply, "prov": prov}[a[0]]()
