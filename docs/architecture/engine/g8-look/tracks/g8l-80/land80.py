"""G8L-80 on the island's land (content/village/paint/ground/land-lNN.webp, 2 px per dp over AREA), over G8L-76's
land76.py: land76's street rule and lawn kept, then

    gravel (5 on)  GRAVEL80, one repaint of the same input as land76's GRAVEL (level 9's earth streets): worn packed
                   gravel, grass creeping over ragged edges, a few loose edge stones in place of the bead kerb; laid
                   GRAVEL_DIM darker, its band's width varied by a low-frequency noise (+-WIDTH dp)
    lawn (4 on)    land76's lawn, its saturation down LAWN_SAT, its value spread widened (tufts and wear show)
    flags (10 on)  the dressed flagstones lifted FLAG_LIFT and their joints deepened (a high-pass, FLAG_JOINT)
    star (12)      the star's own pixels at FLAG_STAR times their contrast about the square's mean
    band (4 on)    the dark furrowed strip against the west wall brought to the neighbouring fields' value

    U=/tmp/g8l80/py/run
    $U land80.py paint gravel <c> | keep gravel <c>
    $U land80.py apply            # every level from G8L-76's sources (wave 16's land + its paintings), in place
    $U land80.py prov
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import common80 as C80  # noqa: E402

sys.path.insert(0, str(HERE.parent / "g8l-76"))
import land76 as L76  # noqa: E402

C, WORK = C80.C, C80.WORK

GRAVEL80 = (
    "Image 1 is the ground of a village seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: grass, a stream, and paths of beaten earth. The "
    "villagers have surfaced their paths with gravel, years ago: every beaten-earth path becomes an old, worn country "
    "road of packed gravel and grit in dull grey-brown and dun, the same value as the beaten earth or a little darker, "
    "never cream, never white, never paler than bare earth; small stones scattered unevenly, two faint wheel ruts, a "
    "few darker damp patches. The edges are ragged and alive: grass tufts and clover creep over the gravel along both "
    "sides, in places the gravel spreads a little wider at a bend or a junction, elsewhere the grass has taken back a "
    "strip of it. No regular kerb and no line of identical stones: only a few loose edge stones of different sizes and "
    "shapes, set unevenly, spaced apart, half sunk in the grass, missing for long stretches. Every path keeps its "
    "course and its junctions. Keep the grass, the stream, the stone banks and everything else exactly as it is. Same "
    "camera, scale, framing and soft light from the upper left; muted, low-contrast palette. No building, no person, "
    "no object, no outline, no text.")
GSEND = L76.SSEND
GRAVEL_DIM = 0.85  # the new gravel's mean value against land76's gravel's
WIDTH = 2.5  # dp: the gravel band grows 2.5 to 5 dp past the walked band (land76: 2.5), by a noise of 25 dp
LAWN_SAT, LAWN_SPREAD = 0.85, 1.1
FLAG_LIFT, FLAG_ADD, FLAG_HP, FLAG_JOINT = 1.08, 8, 0.6, 0.9
FLAG_STAR = 2.0
BEDS = [  # dp, the dark log beds against the west wall (drawn on the level 6 land)
    [(-284, 214), (-255, 203), (-190, 238), (-222, 252)],
    [(-452, 206), (-355, 190), (-333, 213), (-432, 240)],
    [(-404, 266), (-325, 248), (-283, 272), (-370, 292)],
]
BROOK_HEAD = [(17, 437), (28, 477), (38, 492), (30, 548)]  # world66's BROOK from the basin's lip, inside the land


def paint(kind, c):
    C80.call(WORK / f"{kind}_c{c}.png", GRAVEL80, WORK / "gravel_in.png", GSEND)


def keep(kind, c):
    ref = np.asarray(Image.open(WORK / "gravel_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"{kind}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = L76.P.register(ref, cand)
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"{kind}.fit.png")
    print("kept", kind, c, "mean diff", np.round(np.abs(cand - ref).mean(), 2))


def noise(seed, sigma_dp):
    r = np.random.default_rng(seed).standard_normal((C.H // 8, C.W // 8))
    r = nd.gaussian_filter(r, sigma_dp * C.K / 8)
    r = r / np.abs(r).max()
    return np.asarray(Image.fromarray(((r + 1) * 127.5).astype(np.uint8)).resize((C.W, C.H), Image.BILINEAR), float) / 127.5 - 1


def gravel_band(n, nz):
    d = nd.distance_transform_edt(~C.band(n)) / C.K
    return d <= WIDTH + WIDTH * (nz + 1) / 2


def band_mask(L):
    """The dark log beds (BEDS, grown 3 dp), where the land is opaque."""
    from PIL import ImageDraw
    im = Image.new("L", (L.shape[1], L.shape[0]), 0)
    d = ImageDraw.Draw(im)
    for b in BEDS:
        d.polygon([C.px(*p) for p in b], fill=255)
    return nd.binary_dilation(np.asarray(im) > 127, iterations=3 * C.K) & (L[..., 3] > 250)


def lift_beds(rgb, L):
    """The beds brought to the value of the ground round them, their own texture kept at 0.8."""
    m = band_mask(L)
    if not m.any():
        return rgb
    ring = nd.binary_dilation(m, iterations=24) & ~m & (L[..., 3] > 250)
    target = rgb[ring].mean(0)
    # turned earth: the ring's value, a warmer brown
    earth = target * np.array([1.12, 0.98, 0.82])
    out = earth + (rgb - rgb[m].mean(0)) * 0.7
    s = nd.gaussian_filter(m.astype(float), 3)[..., None]
    return rgb * (1 - s) + out * s


def head(rgb, L):
    """The brook's head below the arched bridge, inside the land: dark water and banks (world80's GAPS look)."""
    import world80 as W8
    sh = L.shape[:2]
    pts = [C.px(*p) for p in BROOK_HEAD]
    from PIL import ImageDraw
    def line(half):
        im = Image.new("L", (sh[1], sh[0]), 0)
        ImageDraw.Draw(im).line(pts, fill=255, width=int(2 * half * C.K), joint="curve")
        return np.asarray(im) > 127
    water = nd.gaussian_filter(line(3).astype(float), 1.5)
    bank = nd.gaussian_filter(line(9).astype(float), 3) * (1 - water)
    lum = rgb.mean(-1, keepdims=True)
    wm = line(3) & (L[..., 3] > 250)
    if not wm.any():
        return rgb
    wet = np.array(W8.WATER) + (lum - lum[wm].mean()) * 0.45
    shown = rgb * (1 - bank[..., None] * 0.45)
    return shown * (1 - water[..., None]) + wet * water[..., None]


STONE = ((-95, 442), (14, 8))  # dp: the pale rim stone that sticks out under the round tower at 8 on (centre, radii)


def stone(rgb, L):
    """The pale rim stone darkened to the rim's moss: its light pixels pulled to the ring's mean."""
    (cx, cy), (rx, ry) = STONE
    X, Y = C.px(cx, cy)
    yy, xx = np.ogrid[: L.shape[0], : L.shape[1]]
    e = ((xx - X) / (rx * C.K)) ** 2 + ((yy - Y) / (ry * C.K)) ** 2 <= 1
    e &= L[..., 3] > 128
    if not e.any():
        return rgb
    ring = nd.binary_dilation(e, iterations=8) & ~e & (L[..., 3] > 250)
    target = rgb[ring].mean(0) if ring.any() else rgb[e].mean(0)
    lum = rgb.mean(-1)
    k = (nd.gaussian_filter(e.astype(float), 2) * np.clip((lum - target.mean()) / 30, 0, 1))[..., None]
    out = target + (rgb - rgb[e].mean(0)) * 0.4
    return rgb * (1 - k) + out * k


def flagged(f):
    hp = f - nd.gaussian_filter(f, (1.5, 1.5, 0))
    return f * FLAG_LIFT + FLAG_ADD + hp * FLAG_HP + np.minimum(hp, 0) * FLAG_JOINT


def starred(f):
    m = nd.gaussian_filter(f, (8, 8, 0))
    return m + (f - m) * FLAG_STAR


def apply():
    P, P62, W66 = L76.P, L76.P62, L76.W66
    gravel = L76.full_of(np.asarray(Image.open(WORK / "gravel.fit.png").convert("RGB"), float), L76.SC)
    old = L76.full_of(np.asarray(Image.open(WORK / "gravel76.fit.png").convert("RGB"), float), L76.SC)
    cob = L76.full_of(np.asarray(Image.open(P.WORK / "pave_c0.fit.png").convert("RGB"), float), (P.CX, P.CY, P.CW, P.CH))
    flags = L76.full_of(flagged(np.asarray(Image.open(WORK / "flags.fit.png").convert("RGB"), float)),
                        (P.CX, P.CY, P.CW, P.CH))
    star = L76.full_of(starred(np.asarray(Image.open(W66.WORK / "sq_c0.fit.png").convert("RGB"), float)),
                       (P.CX, P.CY, P.CW, P.CH))
    lawn = np.asarray(Image.open(WORK / "lawn.fit.png").convert("RGB"), float)
    g8 = L76.lawn_mask(8) > 0.5
    lawn = (lawn - lawn[g8].mean(0)) * 0.9 + np.array(L76.LAWN_MEAN)
    grey = lawn.mean(-1, keepdims=True)
    lawn = grey + (lawn - grey) * LAWN_SAT
    mu = lawn[g8].mean(0)
    lawn = mu + (lawn - mu) * LAWN_SPREAD
    b9 = nd.binary_erosion(C.band(9), iterations=3)
    old += (C.orig(9)[..., :3][b9].mean(0) - old[b9].mean(0)) * L76.GRAVEL_PULL
    gravel += old[b9].mean(0) * GRAVEL_DIM - gravel[b9].mean(0)
    nz = noise(80, 25)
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
        lay = []
        if n >= 5:
            b = gravel_band(n, nz)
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
        rgb = lift_beds(rgb, L)
        rgb = head(rgb, L)
        rgb = stone(rgb, L)
        C.save(n, rgb, al)
        print("land", n, [round(float(m.mean()), 4) for _, m in lay])


def prov():
    pp = C.GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-80 (docs/architecture/engine/g8-look/tracks/g8l-80/land80.py):"
    for n in range(1, 13):
        e = p[f"land-l{n:02d}.webp"]
        how = ["the dark log beds against the west wall lifted to the ground's value, the brook's head below the arched "
               "bridge given dark water and banks, the pale rim stone under the round tower darkened"]
        if n >= 4:
            how.append(f"the lawn's saturation at {LAWN_SAT}, its spread at {LAWN_SPREAD}")
        if n >= 5:
            how.append("the streets' gravel from one OpenAI gpt-image-2.6-sunburst repaint of the same input (prompt "
                       f"GRAVEL80 there: worn, ragged edges, loose edge stones), at {GRAVEL_DIM} of land76's value, its "
                       "band 2.5 to 5 dp wide by a noise")
        if n >= 10:
            how.append("the flagstones lifted and their joints deepened")
        if n == 12:
            how.append(f"the star at {FLAG_STAR} times its contrast")
        e["how"] = e["how"].split(tag)[0] + tag + " " + "; ".join(how)
        if n >= 5 and "G8L-80" not in e.get("model", ""):
            e["model"] = e.get("model", "") + " + OpenAI gpt-image-2.6-sunburst (G8L-80)"
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    {"paint": lambda: paint(a[1], int(a[2])), "keep": lambda: keep(a[1], int(a[2])), "apply": apply,
     "prov": prov}[a[0]]()
