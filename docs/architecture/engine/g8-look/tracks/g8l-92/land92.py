"""G8L-92 on the island's land, after round 10, with no new painting: land89's pipeline from wave 19's land (its
snapshots in ~/.cache/g8l89/work/w19 and its arena gains), with its tournament step replaced and round 10's residues.

    tourney (9 on)  G8L-89 laid the list as a rectangle of its painted meadow, graded to the meadow round it: a pale
                    lime halo with a lip. Now level 8's land, pixel for pixel, everywhere G8L-84's edit reached (list,
                    halo, the path to the gate road) and where G8L-89 moved or graded it; on it, only the painted
                    things (sand lane, rails, tents, bales, stand, rack, pennants and poles) under a tight mask cut by
                    colour inside hand-drawn boxes, moved TOUR_SHIFT as G8L-89 did, sharpened, a contact shadow.

    U=/tmp/g8l80/py/run
    $U land92.py apply
"""
import pathlib, shutil, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "g8l-89")]
import land89 as L89  # noqa: E402

K, AREA, GROUND = L89.K, L89.AREA, L89.GROUND
WORK = pathlib.Path.home() / ".cache/g8l92/work"


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# dp, where G8L-84 laid it (before G8L-89's shift): each box with the colour rule that keeps its painted thing and
# leaves the edit's pale meadow out
TOUR_PARTS = {
    "tents": rect(229, 5, 261.5, 28.75),
    "bales_w": rect(226.5, 32.5, 243, 46),
    "list": [(238, 28), (259, 19.5), (336, 76), (333, 83), (312, 93), (238, 37)],
    "stand": rect(315.75, 25, 344.5, 48),
    "bales_e": rect(325, 58.75, 342.5, 75.5),
    "tent_se": rect(314, 79.5, 336, 99.5),
    "rack": rect(250.75, 53.75, 265.75, 68),
}
FLAG_ZONE = rect(267, 10, 319.5, 63.75)
POLES = ((390, 128), (424, 152), (458, 172), (493, 198), (528, 222), (566, 252))  # px x2 from (1620, 420): x, top
TOUR_BOX = (165, -35, 350, 228)  # dp: G8L-84's edit (list, halo, path to the gate road) and G8L-89's moved copy
TOUR_SHIFT = L89.TOUR_SHIFT
TOUR_USM = (1.2, 1.4)  # px sigma, amount: an unsharp mask on the painted things only (inside their mask, no halo)
TOUR_CLOTH = 0.74  # the cream cloth's value x (it read as white cubes)
TOUR_SAND = 0.86  # the lane's pale sand x (the island's day grade lifts it to the palest ground of its corner)
TOUR_SHADOW = (2.5, 0.7, 0.55)  # dp offset east, blur dp, ground x: under tents, bales and stand
TOUR_WORN = (2.5, 0.6, 0.62, 0.8)  # dp wide outside the lane's rails, share toward earth, earth = sand x, foot x
# within 1 dp: the trampled ground along the rail only, its earth the lane's own sand darkened


def tour_mask(L9, L8):
    """The painted things of G8L-84's tournament ground on wave 19's level 9 land (bool, land px)."""
    rgb = L9[..., :3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = rgb.mean(-1)
    d = nd.gaussian_filter(np.abs(L9[..., :3] - L8[..., :3]).sum(-1), 0.7)
    warm = lambda t: r - g > t
    rules = {"tents": warm(10), "bales_w": warm(10), "list": warm(12) | ((lum < 60) & warm(3)), "stand": warm(20) | ((lum < 58) & warm(2)),
             "bales_e": warm(10), "tent_se": warm(14), "rack": (d > 30) & warm(6)}
    m = np.zeros(lum.shape, bool)
    solid = np.zeros(lum.shape, bool)
    lane = np.zeros(lum.shape, bool)
    for k, pg in TOUR_PARTS.items():
        P = L89.poly([pg])
        part = nd.binary_closing(P & rules[k] & (d > 25), iterations=1) & P
        m |= part
        if k in ("tents", "bales_w", "stand", "bales_e", "tent_se"):
            solid |= part
        if k == "list":
            lane = part
    FZ = L89.poly([FLAG_ZONE])
    flags = FZ & (d > 30) & ((r - g > 22) | ((b > r + 3) & (b > g - 3)))
    pole = np.zeros_like(FZ)
    for X, top in POLES:  # the darkest column of a 7 px window, row by row, from the flag down to the rail
        bot = 180 + (X - 345) * 0.73
        for Y in range(420 + top // 2, 420 + int(bot) // 2):
            x0 = 1620 + X // 2 - 3
            c = x0 + int(np.argmin(lum[Y, x0 : x0 + 7]))
            pole[Y, c - 1 : c + 1] = True
    return nd.binary_opening(m, iterations=1) | flags | pole, nd.binary_opening(solid, iterations=1), lane


def tour_zone(L9, L8):
    """Where level 9 takes level 8's land as it is: TOUR_BOX, away from the island's rim (alpha differs there)."""
    x, y, w, h = TOUR_BOX[0], TOUR_BOX[1], TOUR_BOX[2] - TOUR_BOX[0], TOUR_BOX[3] - TOUR_BOX[1]
    box = L89.poly([rect(x, y, x + w, y + h)])
    rim = nd.binary_dilation(np.abs(L9[..., 3] - L8[..., 3]) > 2, iterations=6 * K)
    return box & ~rim


def tourney(L, L8, W9, W8):
    """L: level n's land so far; L8: level 8's final land; W9, W8: wave 19's level 9 and 8 (G8L-84's edit)."""
    out = L.copy()
    z = tour_zone(L, L8)
    out[z] = L8[z]
    m, solid, lane = tour_mask(W9, W8)
    rgb = W9[..., :3].copy()
    lo = nd.gaussian_filter(rgb, (TOUR_USM[0], TOUR_USM[0], 0))
    sharp = np.clip(rgb + TOUR_USM[1] * (rgb - lo), 0, 255)
    rgb = np.where(m[..., None], sharp, rgb)
    lum = rgb.mean(-1, keepdims=True)
    cloth = m[..., None] & (lum > 110) & (np.abs(rgb[..., :1] - rgb[..., 2:3]) < 70)
    rgb = np.where(cloth, rgb * TOUR_CLOTH, rgb)
    sand = lane[..., None] & ~cloth & (lum > 90)
    rgb = np.where(sand, rgb * TOUR_SAND, rgb)
    dx, dy = TOUR_SHIFT
    sh = lambda a: np.roll(a, (dy * K, dx * K), axis=(0, 1))
    mm, ss, rr, ll = sh(m), sh(solid), sh(rgb), sh(lane)
    ox, blur, k = TOUR_SHADOW
    cast = np.clip(nd.gaussian_filter(np.roll(ss.astype(float), int(ox * K), axis=1), blur * K), 0, 1)
    cast *= nd.binary_dilation(ss, iterations=int(4 * K)) & ~mm  # a contact shadow, not a band
    base = out[..., :3] * (1 - (1 - k) * cast[..., None])
    wide, share, dark, foot = TOUR_WORN
    dist = nd.distance_transform_edt(~ll) / K
    nzf = np.clip(0.6 + nd.gaussian_filter(np.random.default_rng(92).standard_normal(dist.shape), 1.5 * K) * 4, 0, 1)
    band = (np.clip(1 - dist / wide, 0, 1) * (dist > 0) * nzf * ~mm)[..., None]
    earth = np.median(rr[ll], 0) * dark
    base = base * (1 - share * band) + earth * share * band
    base = base * (1 - (1 - foot) * (np.clip(1 - dist / 1.0, 0, 1) * (dist > 0) * ~mm)[..., None])
    a = np.clip(nd.gaussian_filter(mm.astype(float), 0.5), 0, 1)
    a = np.maximum(a, mm)[..., None]
    out[..., :3] = base * (1 - a) + rr * a
    out[..., 3] = np.maximum(out[..., 3], mm * 255.0)
    return out


GRAVEL_SAT, GRAVEL_COOL, GRAVEL_VALUE = 0.6, (1.0, 0.955, 1.02), 0.95  # land89's 0.78, (0.97, 1, 1.05), 1: its green
# out (the cooling there lifted green over red), a notch darker (it read pale)
PEBBLE_LIFT = 1.04  # land89's 1.1: the light pebbles read as a pale moss
VERGE = (1.5, 0.84, 0.98)  # land89's kerb 1.05: the lit edge stones read as a pale mossy edging; now a faint shade


def gravel(L, n, nz):
    """land89's gravel with round 10's values (above)."""
    b = L89.L80.gravel_band(n, nz) & (L[..., 3] > 250)
    if n >= 7:
        b &= ~L89.L76.heart()
    s = L89.L76.soft(b)[..., None]
    rgb = L[..., :3]
    lum = rgb.mean(-1, keepdims=True)
    g = lum + (rgb - lum) * GRAVEL_SAT
    g = g * np.array(GRAVEL_COOL)
    g *= lum * GRAVEL_VALUE / np.maximum(g.mean(-1, keepdims=True), 1)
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


LAWN_FLAT = (12, 0.3)  # dp, share kept: the lawn's own low-frequency light (soft pale blotches in the land paint,
# 5 to 95 % of its 24 dp mean value 29 to 56 at 12) brought to its median, a share kept; the grass detail under it kept


def lawn_flat(L, n):
    """The heart lawn's airbrushed light patches (in the land paint, under the engine's heart grade) evened out: a
    gain on the lawn's low frequency only, toward its median, so the grass texture stays."""
    zone = np.clip(nd.gaussian_filter(L89.L84.poly([L89.L84.HEART]).astype(float), 4 * K), 0, 1) * L89.L76.lawn_mask(n)
    m = (zone > 0.5) & (L[..., 3] > 250)
    rgb = L[..., :3]
    lum = rgb.mean(-1)
    sig, keep = LAWN_FLAT
    w = m.astype(float)
    lo = nd.gaussian_filter(lum * w, sig * K) / np.maximum(nd.gaussian_filter(w, sig * K), 1e-3)
    target = np.median(lo[m])
    gain = np.clip((target + (lo - target) * keep) / np.maximum(lo, 1), 0.6, 1.5)
    k = zone[..., None]
    return np.dstack([rgb * (1 - k) + rgb * gain[..., None] * k, L[..., 3:4]])


def brook_land(L, n, kind):
    """The brook's stretch the land paints above the bridge's foot (world92.BROOK): grown over at 4 to 7 (no bridge
    yet), a dark blue reflection with a dark bank from 8, by day (the night keeps its own water)."""
    import world92 as W92
    rgb = L[..., :3]
    water, bank = W92.brook_masks(rgb, L89.px, K)
    if n <= 7:
        out = W92.hide(rgb, water, bank, K)
    elif kind == "land":
        out = W92.brook(rgb, water, bank)
    else:
        return L
    return np.dstack([out, L[..., 3:4]])


def apply():
    L89.PATH_FADE = 0.95  # land84's beaten path below the square grown over all but entirely (land89: 0.65): it read
    # as a pale streak on the lawn, down toward the wall
    L89.ARENA_ROAD = []  # land89 kept the island land's own copy of the arena's road to the farm track (grown 4 dp):
    # at 9 to 12 it stood as a pale, blurred piece of track under the arena, cut from the track the tile draws; the
    # engine lays that road itself (road:roads@-5..-3,-6), so the countryside's tile now shows there as at 8
    nz = L89.L80.noise(80, 25)
    W8, W9 = L89.src("land", 8), L89.src("land", 9)
    for kind in ("land", "night"):
        L8f = None
        for n in range(1, 13):
            L, done = L89.src(kind, n), []
            if n >= 9:
                L = L89.arena(L, L89.src(kind, 8), kind)
                done.append("arena")
            if n >= 4 and kind == "land":
                L = lawn_flat(L89.lawn(L, n), n)
                done.append("lawn")
            if n >= 5 and kind == "land":
                L = gravel(L, n, nz)
                done.append("gravel")
            if n == 12 and kind == "land":
                L = L89.star(L)
                done.append("star")
            if n >= 4 and (n <= 7 or kind == "land"):
                L = brook_land(L, n, kind)
                done.append("brook")
            if n == 8:
                L8f = L
            if n >= 9 and kind == "land":
                L = tourney(L, L8f, W9, W8)
                done.append("tourney")
            if done:
                L89.save(kind, n, L)
            else:
                shutil.copyfile(L89.WORK / f"w19/{kind}-l{n:02d}.webp", GROUND / f"{kind}-l{n:02d}.webp")
            print(kind, n, done, flush=True)


if __name__ == "__main__":
    {"apply": apply}[sys.argv[1]]()
