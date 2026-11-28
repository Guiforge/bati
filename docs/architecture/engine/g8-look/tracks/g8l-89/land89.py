"""G8L-89 on the island's land (content/village/paint/ground/land-lNN.webp and night-lNN.webp, 2 px per dp over
AREA), after round 9, with no new painting: every change re-composites, masks, moves or grades paint that exists.

    arena (9 on)   the field behind the champion arena: from 9 the island's land covered the countryside there with
                   its own, darker copy of the ploughed field, a hedge band across the farm track and a stone edge,
                   which the bake grades as island and feathers into the brighter world tile: a torn patch with a dark
                   wedge. That new cover is given back to the world tile (the land's alpha and colour of level 8)
                   outside the arena's footprint, its yard and its road to the track (ARENA_KEEP), feathered.

    U=/tmp/g8l80/py/run
    $U land89.py apply      # every level from wave 19's land (snapshotted on the first run under WORK/w19)
"""
import pathlib, shutil, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE.parent / "g8l-84")]
import common84 as C84  # noqa: E402  (G8L-76's helpers and wave 16's land, through G8L-80's and G8L-84's)
import land84 as L84  # noqa: E402
import land80 as L80  # noqa: E402

C, L76 = C84.C, L84.L76
GROUND = ROOT / "content/village/paint/ground"
WORK = pathlib.Path.home() / ".cache/g8l89/work"
AREA, K = (-638, -230, 1156, 748), 2
W, H = AREA[2] * K, AREA[3] * K


def px(x, y):
    return (x - AREA[0]) * K, (y - AREA[1]) * K


def cell(gx, gy):
    """Grid corner -> map dp (projection.ts, CELL_DP 48)."""
    return (gx - gy) * 24, (gx + gy) * 12


def diamond(gx, gy, w, h):
    return [cell(gx, gy), cell(gx + w, gy), cell(gx + w, gy + h), cell(gx, gy + h)]


def poly(polys):
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    for pg in polys:
        d.polygon([px(*p) for p in pg], fill=255)
    return np.asarray(im) > 127


def src(kind, n):
    """Wave 19's file, kept on the first read."""
    (WORK / "w19").mkdir(parents=True, exist_ok=True)
    o = WORK / f"w19/{kind}-l{n:02d}.webp"
    if not o.exists():
        shutil.copyfile(GROUND / f"{kind}-l{n:02d}.webp", o)
    return np.asarray(Image.open(o).convert("RGBA"), float)


def save(kind, n, rgba):
    al = rgba[..., 3:4]
    o = np.dstack([np.where(al > 0, np.clip(rgba[..., :3], 0, 255), 0), al]).astype(np.uint8)
    Image.fromarray(o, "RGBA").save(GROUND / f"{kind}-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)


ARENA = (-8, -6, 3, 3)  # layout.json placement and footprint
ARENA_ROAD = [diamond(gx, -6, 1, 1) for gx in (-5, -4, -3)]  # engine roads: road:roads@-5..-3,-6/east, to the track
ARENA_MARGIN, ARENA_FEATHER = 14, 5  # dp: the footprint grown this much keeps the island land (yard, foot); feather
ARENA_BOX = (-220, -230, 440, 170)  # dp: only here (the field behind the arena and its edges)


def tiles(n, suffix):
    """Level n's world tiles under the land, on the land's grid (2 px per dp over AREA): `suffix` "" (the day source),
    ".recul" (the calmed day the countryside shows) or ".nuit"."""
    sys.path.insert(0, str(HERE.parent / "g8l-50"))
    import world50 as W50
    out = np.zeros((H, W, 3))
    for t, (tx, ty) in W50.TILES.items():
        img = Image.open(C.SOL / f"{C.variant_at(t, n)}{suffix}.webp").convert("RGB").resize(
            (W50.TILE_DP[0] * K, W50.TILE_DP[1] * K), Image.LANCZOS)
        x0, y0 = (tx - AREA[0]) * K, (ty - AREA[1]) * K
        a = np.asarray(img, float)
        sx, sy = max(0, -x0), max(0, -y0)
        dx, dy = max(0, x0), max(0, y0)
        w, h = min(a.shape[1] - sx, W - dx), min(a.shape[0] - sy, H - dy)
        if w > 0 and h > 0:
            out[dy : dy + h, dx : dx + w] = a[sy : sy + h, sx : sx + w]
    return out


def arena_zone(L8):
    """Where level 9's land newly covers the countryside behind the arena (land 8 not opaque), outside ARENA_KEEP,
    feathered ARENA_FEATHER."""
    keep = nd.binary_dilation(poly([diamond(*ARENA)]), iterations=ARENA_MARGIN * K) | nd.binary_dilation(
        poly(ARENA_ROAD), iterations=4 * K)
    x, y, w, h = ARENA_BOX
    box = np.zeros((H, W), bool)
    (x0, y0), (x1, y1) = px(x, y), px(x + w, y + h)
    box[max(0, y0):y1, x0:x1] = True
    back = box & ~keep & (L8[..., 3] < 250)
    back = nd.binary_dilation(back, iterations=3 * K) & box & ~keep  # past land 8's own soft edge
    s = np.clip(nd.gaussian_filter(back.astype(float), ARENA_FEATHER * K), 0, 1)
    return np.maximum(s, back * 1.0)[..., None]


def arena(L, L8, kind):
    """The countryside's own field (its world tile, the calmed day or the night) laid into the land there, through a
    gain fitted on the stills (WORK/arena-gain-<kind>.npy: render at 8 over render at 9, low frequency, per channel,
    and a detail factor), so the bake's island grade gives back what level 8 shows."""
    s = arena_zone(L8)
    t = tiles(9, ".recul" if kind == "land" else ".nuit")
    g = WORK / f"arena-gain-{kind}.npz"
    if g.exists():
        z = np.load(g)
        lo = nd.gaussian_filter(t, (4 * K, 4 * K, 0))
        t = (lo + (t - lo) * float(z["detail"])) * z["gain"]
    rgb = L[..., :3] * (1 - s) + t * s
    return np.dstack([rgb, L[..., 3:4]])


STAR_LIFT, STAR_WARM, STAR_SAT = 1.1, (1.04, 1.0, 0.92), 0.7  # the star's stone against the slabs under it:
# lighter, warmer, and the painted star's gilt taken down to stone
STAR_JOINT = 0.72  # its outline, a thin joint, so it reads as stone set in the paving


def star(L):
    """Level 12's star: land84 laid its arms in dark stone (STAR_DARK 24) over the paving, and their soft edge and
    tips reached the lawn. The dark layer is taken back out (it is a known function of the square's paint), and the
    arms are laid again as lighter warm stone with a thin dark joint, on paving only."""
    P, P62 = L76.P, L76.P62
    sqp = L84.slabs(np.asarray(Image.open(L76.W66.WORK / "sq_c0.fit.png").convert("RGB"), float))
    at = (P.CX, P.CY, P.CW, P.CH)
    under = L76.full_of(L84.star84(sqp), at)
    sd, sa = L84.star_layer(sqp)
    dark = L76.full_of(sd, at)
    a = L76.full_of(np.repeat(sa, 3, -1), at)[..., :1]
    H, opaque = L76.heart(), C.orig(12)[..., 3] > 250
    pave = (P62.masks()[12] | (L76.grow(C.band(12), 3) & H) | L76.grow(P.square(), 3)) & opaque
    k = a * L76.soft(pave)[..., None]  # how land84 laid it
    rgb = L[..., :3]
    pre = np.where(k < 0.6, (rgb - dark * k) / np.maximum(1 - k, 0.4), under)
    on = a * L76.soft(nd.binary_erosion(pave, iterations=2 * K) & (L76.lawn_mask(12) < 0.05))[..., None]
    g = pre.mean(-1, keepdims=True)
    stone_ = (g + (pre - g) * STAR_SAT) * STAR_LIFT * np.array(STAR_WARM)
    out = pre * (1 - on) + stone_ * on
    edge = np.clip(nd.gaussian_filter(on[..., 0], 0.8) - nd.grey_erosion(on[..., 0], size=3), 0, 1)[..., None]
    out = out * (1 - (1 - STAR_JOINT) * edge)
    box = np.zeros((H.shape[0], H.shape[1], 1))
    box[np.nonzero(np.maximum(k[..., 0], on[..., 0]) > 0.003)] = 1
    box = nd.binary_dilation(box[..., 0], iterations=3)[..., None]
    return np.dstack([np.where(box, out, rgb), L[..., 3:4]])


GRAVEL_SAT, GRAVEL_COOL = 0.78, (0.97, 1.0, 1.05)  # the gravel greyer and cooler than earth, its value kept
PEBBLE_LIFT = 1.1  # what is lighter than its 3 dp surroundings (the painted pebbles), one notch up
VERGE = (1.5, 0.84, 1.05)  # dp wide; the grass just outside the band x, the edge stones just inside x


def gravel(L, n, nz):
    """Every gravelled street outside the heart (land84's band), 5 to 12: greyer and cooler than earth at the same
    value, its pebbles a notch lighter, its verge crisper (a thin shade on the grass side, the edge stones lit)."""
    b = L80.gravel_band(n, nz) & (L[..., 3] > 250)
    if n >= 7:
        b &= ~L76.heart()
    s = L76.soft(b)[..., None]
    rgb = L[..., :3]
    lum = rgb.mean(-1, keepdims=True)
    g = lum + (rgb - lum) * GRAVEL_SAT
    g = g * np.array(GRAVEL_COOL)
    g *= lum / np.maximum(g.mean(-1, keepdims=True), 1)
    loc = nd.gaussian_filter(lum, (3 * K, 3 * K, 0))
    peb = np.clip((lum - loc - 4) / 10, 0, 1)
    g = g * (1 + (PEBBLE_LIFT - 1) * peb)
    out = rgb * (1 - s) + g * s
    w, grass, kerb = VERGE
    d_out = nd.distance_transform_edt(~b) / K
    d_in = nd.distance_transform_edt(b) / K
    shade = (np.clip(1 - d_out / w, 0, 1) * (d_out > 0))[..., None]
    lit = (np.clip(1 - d_in / w, 0, 1) * (d_in > 0))[..., None]
    out = out * (1 - (1 - grass) * shade) * (1 + (kerb - 1) * lit)
    return np.dstack([out, L[..., 3:4]])


TOUR_POLY = [(212, 2), (262, -6), (352, 28), (352, 112), (318, 114), (250, 82), (212, 32)]  # dp: G8L-84's tournament ground
# as laid (list, pavilions, stand, pennants, bales, rack); its path down to the east gate's road stays where it is
TOUR_SHIFT = (-30, 0)  # dp: west, so the stand's end (342) comes inside the opening frame's edge (322 at 9 to 12); the
# cream pavilion then stands on the path's head, the rack 12 dp off the quarry, the red pavilion below the tower's foot
TOUR_FILL = (12, 100)  # dp: the grass grain where it stood comes from the meadow this far below (past the path)
TOUR_DETAIL, TOUR_SAND, TOUR_SAT = 1.5, 0.72, 1.15  # its local contrast x, its pale sand and cloth x (they read as a veil)
TOUR_SHADOW = (3.5, 0.8, 0.35)  # dp offset along the sun (+x), blur dp, ground x under it: tents' and stands' contact


def shift(a, dx, dy):
    return nd.shift(a, (dy * K, dx * K) + (0,) * (a.ndim - 2), order=1, mode="constant")


def heal(L, region, r=3):
    """Thin alpha holes inside the land (translucent seams left by an earlier mask) closed within region: alpha 255,
    the colour of the opaque ground round them (a normalised blur)."""
    op = L[..., 3] > 250
    holes = region & nd.binary_closing(op, iterations=r * K) & ~op
    holes &= ~nd.binary_opening(holes, iterations=2 * K)  # thin seams only: a broad translucent edge stays as it is
    w = op.astype(float)
    fill = nd.gaussian_filter(L[..., :3] * w[..., None], (K, K, 0)) / np.maximum(nd.gaussian_filter(w, K), 1e-3)[..., None]
    out = L.copy()
    out[holes, :3] = fill[holes]
    out[holes, 3] = 255
    return out


def tourney(L, L8):
    """The tournament ground moved TOUR_SHIFT: what level n's land adds over 8's inside TOUR_POLY (the painted list,
    its tents and stand, their grass halo), laid back to 8's meadow where it stood and pasted again shifted, its
    contrast brought to the fields', a contact shadow cast east of each tent, stand and rail."""
    box = poly([TOUR_POLY])
    near = nd.binary_dilation(box, iterations=40 * K)
    L, L8 = heal(L, near), heal(L8, near)
    both = (L[..., 3] > 250) & (L8[..., 3] > 250)
    d = nd.gaussian_filter(np.abs(L[..., :3] - L8[..., :3]).sum(-1), K)
    thing = box & both  # the ground inside it moves with it: no seam inside the list
    halo = nd.binary_dilation(thing, iterations=2 * K) & both
    f = lambda m, r: np.clip(nd.gaussian_filter(m.astype(float), r * K), 0, 1)[..., None]
    rgb = L[..., :3]
    s0 = np.maximum(f(halo, 1.5), halo[..., None] * 1.0)
    fx, fy = TOUR_FILL
    # where it stood: the meadow round it (a normalised blur that leaves the list out), with the grain of the meadow
    # TOUR_FILL away, its strong strokes (a path, a bank) clipped
    out_ = (~nd.binary_dilation(halo, iterations=K) & (rgb.mean(-1) < 95) & (rgb.mean(-1) > 50)).astype(float)  # grass: not the sand path, not the wood's shade
    lo = nd.gaussian_filter(rgb * out_[..., None], (14 * K, 14 * K, 0)) / np.maximum(
        nd.gaussian_filter(out_, 14 * K), 1e-3)[..., None]
    src_ = np.dstack([shift(rgb[..., c], -fx, -fy) for c in range(3)])
    grain = np.clip(src_ - nd.gaussian_filter(src_, (3 * K, 3 * K, 0)), -22, 22)
    fill = lo + grain
    base = rgb * (1 - s0) + fill * s0
    # the moved ground: contrast to the fields', the pale sand and cloth taken down, a contact shadow
    # only on the warm painted things (sand, cloth, wood), feathered: the grass round them keeps its tone,
    # a lifted halo read as a tappable patch
    warmish = (rgb[..., 0] - rgb[..., 1] > 6) & (rgb.mean(-1) > 70)  # sand, cloth, wood, straw: not the grass
    obj = nd.binary_dilation(nd.binary_opening(thing & warmish, iterations=1), iterations=K)
    obj = np.clip(nd.gaussian_filter(obj.astype(float), K), 0, 1)[..., None]
    loc = nd.gaussian_filter(rgb, (4 * K, 4 * K, 0))
    t = loc + (rgb - loc) * (1 + (TOUR_DETAIL - 1) * obj)
    lum = rgb.mean(-1, keepdims=True)
    t = t * (1 - (1 - TOUR_SAND) * np.clip((lum - 120) / 40, 0, 1) * obj)
    warm = np.clip((rgb[..., :1] - rgb[..., 1:2] + 4) / 16, 0, 1) * obj  # sand, cloth, wood
    tg = t.mean(-1, keepdims=True)
    t = t * (1 - warm) + (tg + (t - tg) * TOUR_SAT) * warm
    up = thing & (nd.gaussian_filter(np.abs(rgb - L8[..., :3]).sum(-1), K) > 50) & (lum[..., 0] > 105)  # standing,
    # pale: what the edit painted, lighter than the grass; opened so the thin rails and poles cast none, the tents,
    # stand and bales do
    up = nd.binary_opening(up, iterations=K + 1)
    ox, blur, k = TOUR_SHADOW
    sh = np.clip(nd.gaussian_filter(nd.shift(up.astype(float), (0, ox * K), order=0), blur * K), 0, 1) * (1 - up)
    t = t * (1 - (1 - k) * sh[..., None])
    dx, dy = TOUR_SHIFT
    mt, mh = shift(thing.astype(float), dx, dy), shift(halo.astype(float), dx, dy)
    tt = np.dstack([shift(t[..., c], dx, dy) for c in range(3)])
    # the meadow painted round the list (G8L-84's edit, washed pale) brought to the meadow round its new place: at
    # the old place the countryside's grade darkened it, nearer the town the island's lifts it to a lime halo
    mo = shift(obj[..., 0], dx, dy)
    grass = (mh > 0.5) & (mo < 0.05)
    ring = nd.binary_dilation(mh > 0.5, iterations=8 * K) & ~(mh > 0.01) & (L[..., 3] > 250)
    k_ = base[ring].mean(0) / np.maximum(tt[grass].mean(0), 1)
    tt = tt * (1 + (k_[None, None, :] - 1) * (1 - mo[..., None]))
    s1 = np.clip(nd.gaussian_filter(mh, 1.5 * K), 0, 1) * (mh > 0.01)
    s1 = np.maximum(s1, mt)[..., None] * (L[..., 3:4] > 250)
    out = base * (1 - s1) + tt * s1
    return np.dstack([out, L[..., 3:4]])


LAWN_GAIN, LAWN_SAT = (0.76, 0.76, 0.79), 0.68  # the heart lawn x per channel, then its saturation x: toward the
# fields' green round the town (hero-12-day, wave 19: the lawn's green px HSV s 0.40 v 0.44, the fields' 0.31 v 0.32;
# a first step at 0.82 / 0.78 gave 0.36 v 0.38, the heart's grade amplifying)
PATH_FADE = 0.65  # land84's beaten path (HEART_PATH) taken this far back toward the lawn round it: it read as a pale
# flat spot under the square


def lawn(L, n):
    """The heart lawn (land76's lawn mask, inside land84's HEART) toward the fields' green, its pale beaten path
    mostly grown back over. Every level 4 to 12, as the lawn is the same land at all of them."""
    zone = np.clip(nd.gaussian_filter(L84.poly([L84.HEART]).astype(float), 4 * K), 0, 1) * L76.lawn_mask(n)
    rgb = L[..., :3]
    g = rgb * np.array(LAWN_GAIN)
    m = g.mean(-1, keepdims=True)
    g = m + (g - m) * LAWN_SAT
    path = nd.gaussian_filter(L84.line(L84.HEART_PATH, 3).astype(float), K) * zone
    around = nd.gaussian_filter(g, (6 * K, 6 * K, 0))
    g = g * (1 - PATH_FADE * path[..., None]) + (around + (g - nd.gaussian_filter(g, (K, K, 0)))) * PATH_FADE * path[..., None]
    out = rgb * (1 - zone[..., None]) + g * zone[..., None]
    return np.dstack([out, L[..., 3:4]])


TOUR_MEADOW = (12, 15, 40)  # dp: the grass this far round the moved list is brought to the median of the meadow
# in a ring this far out (G8L-84's edit washed the meadow round the list pale; the countryside's grade at the old
# place hid it, the island's nearer the town lifts it to a lime halo)


def tour_meadow(L):
    """The grass round the moved list (not its warm things) to the meadow's own value round it, per channel, by
    a low-frequency gain (its grain kept)."""
    rgb = L[..., :3]
    dx, dy = TOUR_SHIFT
    moved = poly([[(x + dx, y + dy) for x, y in TOUR_POLY]])
    r0, r1, r2 = TOUR_MEADOW
    zone = nd.binary_dilation(moved, iterations=r0 * K)
    ring = nd.binary_dilation(moved, iterations=r2 * K) & ~nd.binary_dilation(moved, iterations=r1 * K) & (
        L[..., 3] > 250) & (rgb.mean(-1) < 95)
    things = (rgb[..., 0] - rgb[..., 1] > 14) & (rgb.mean(-1) > 80)  # sand, cloth, wood: the straw-green border is grass
    grass = zone & ~nd.binary_dilation(things, iterations=K) & (L[..., 3] > 250)
    w_ = grass.astype(float)
    lo = nd.gaussian_filter(rgb * w_[..., None], (5 * K, 5 * K, 0)) / np.maximum(nd.gaussian_filter(w_, 5 * K), 1e-3)[..., None]
    target = np.median(rgb[ring], 0)
    gain = np.clip(target / np.maximum(lo, 1), 0.6, 1.05)
    w = np.clip(nd.gaussian_filter(zone.astype(float), 4 * K), 0, 1)[..., None] * np.clip(
        nd.gaussian_filter(grass.astype(float), K), 0, 1)[..., None]
    out = rgb * (1 - w) + rgb * gain * w
    return np.dstack([out, L[..., 3:4]])


def apply():
    nz = L80.noise(80, 25)
    for kind in ("land", "night"):
        L8 = src(kind, 8)
        for n in range(1, 13):
            L, done = src(kind, n), []
            if n >= 9:
                L = arena(L, L8, kind)
                done.append("arena")
            if n >= 9 and kind == "land":
                L = tour_meadow(tourney(L, L8))
                done.append("tourney")
            if n >= 4 and kind == "land":
                L = lawn(L, n)
                done.append("lawn")
            if n >= 5 and kind == "land":
                L = gravel(L, n, nz)
                done.append("gravel")
            if n == 12 and kind == "land":
                L = star(L)
                done.append("star")
            if done:  # an untouched level keeps wave 19's bytes
                save(kind, n, L)
            else:
                shutil.copyfile(WORK / f"w19/{kind}-l{n:02d}.webp", GROUND / f"{kind}-l{n:02d}.webp")
            print(kind, n, done)


def prov():
    import json
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-89 (docs/architecture/engine/g8-look/tracks/g8l-89/land89.py, no model call):"
    for kind in ("land", "night"):
        for n in range(1, 13):
            how = []
            if n >= 9:
                how.append("the field behind the champion arena given back to the countryside's own tile (its calmed day, "
                           "or its night), through a gain fitted on the stills (fit89.py), outside the arena's yard")
            if kind == "land":
                if n >= 9:
                    how.append(f"the tournament ground moved {TOUR_SHIFT} dp, its warm painted things' contrast "
                               f"x{TOUR_DETAIL}, a contact shadow east of each tent and stand; where it stood, the meadow")
                if n >= 4:
                    how.append(f"the heart lawn x{LAWN_GAIN}, saturation x{LAWN_SAT}, its beaten path {PATH_FADE} grown over")
                if n >= 5:
                    how.append(f"the gravel greyer (saturation x{GRAVEL_SAT}) and cooler at the same value, its pebbles "
                               f"x{PEBBLE_LIFT}, a crisper verge")
                if n == 12:
                    how.append("the star's dark stone taken back out, its arms laid again as lighter warm stone with a thin "
                               "joint, on paving only")
            if not how:
                continue
            k = f"{kind}-l{n:02d}.webp"
            if k not in p:
                continue
            p[k]["how"] = p[k]["how"].split(tag)[0] + tag + " " + "; ".join(how)
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    {"apply": apply, "prov": prov}[sys.argv[1]]()
