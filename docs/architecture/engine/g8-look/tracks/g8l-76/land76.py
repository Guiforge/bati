"""G8L-76 on the island's land (content/village/paint/ground/land-lNN.webp, 2 px per dp over AREA): streets whose
material steps with the level, and a heart lawn that is not one flat green.

The street rule (one painting per material, pasted under each level's walked bands, so every level that shows a
material shows the same stones; band(n) only grows with n, band(12) holds them all):

    1 to 4    trodden earth (the land as wave 16 left it)
    5, 6      gravel with a kerb of small set stones, every street (GRAVEL: one repaint of level 9's earth streets)
    7 to 9    cobbles inside the heart (pave55's candidate 0, the heart crop CX..CH), gravel outside it
    10        the avenue (the round square and its arms to the gates, pave62's mask) in dressed flagstones (FLAGS:
              one repaint of pave55's cobbled heart), the other heart streets cobbled, gravel outside
    11        every heart street in dressed flagstones
    12        11, with G8L-66's star square and avenue (sq_c0.fit) under the avenue mask

The lawn (levels 4 to 12): LAWN, one repaint of level 8's land, grass only, pasted on the grass (off the walked bands,
the stream and the plots), fading out over EDGE dp toward the island's edge so the rim stays as painted.

    U=/tmp/g8l-76/py   (uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python -I)
    $U land76.py prep gravel|lawn|flags
    $U land76.py paint gravel|lawn|flags <c>
    $U land76.py keep gravel|lawn|flags <c>      # registered onto its input: WORK/<kind>.fit.png
    $U land76.py apply                           # every level from WORK/orig (wave 16's land), written in place
    $U land76.py prov
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common76 as C  # noqa: E402
import pave55 as P  # noqa: E402
import pave62 as P62  # noqa: E402
import world66 as W66  # noqa: E402

WORK = C.WORK
# the streets' crop (land px): band(12) spans px x 740..1863, y 215..1377
SC = (680, 170, 1248, 1264)
SSEND = (1536, 1552)
LSEND = (2688, 1744)  # the whole land
EDGE = 8  # dp, the lawn paste fades out this far inside the island's edge (its own rough edge grass shows)
LAWN_MEAN = (45.0, 49.0, 31.0)  # the old lawn's mean (44, 50, 26), blue lifted a little: the repaint came 50 % brighter
GRAVEL_PULL = 0.65  # of the way from the gravel's mean to the earth streets' (111 -> 95 in value)

GRAVEL = (
    "Image 1 is the ground of a village seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: grass, a stream, and paths of beaten earth. The "
    "villagers have improved their paths: re-surface every beaten-earth path with packed fine gravel and grit in warm "
    "grey and buff, a little paler and more even than bare earth, with small stones scattered in it and a faint worn "
    "line down the middle, and edge each side of every path with a neat line of small set stones (a low kerb of "
    "rounded grey cobbles, one stone wide) that holds the gravel in. Every path keeps exactly its course, its width and "
    "its junctions. Keep the grass, the stream, the stone banks, any cobbled stretch and everything else exactly as it "
    "is. Same camera, scale, framing and soft light from the upper left; muted, low-contrast palette, the gravel never "
    "white, never blue. No building, no person, no object, no outline, no text.")
LAWN = (
    "Image 1 is the ground of a village seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: a meadow with paths, a stream, a few plots, and "
    "an edge of hedges and stones. The meadow is painted as one even green. Give it the natural variety of a real "
    "village green that people and animals use: broad soft patches of different grasses (a deep cool green where it is "
    "damp, a dry straw-olive where it is worn or sunny, clover and moss, short grazed turf), a few worn pale tracks and "
    "bare earth spots near the paths, scattered tufts and a few wild flowers, the grass rougher, longer and more olive "
    "toward the outer edges of the meadow. The changes are in colour and texture only, soft and gradual, large patches "
    "rather than speckle; overall the meadow stays the same brightness, slightly less saturated, never yellow-green, "
    "never lime. Keep every path, the stream, the plots, the hedges, the stones and everything else exactly as it is, "
    "same place and size. Same camera, scale, framing and soft light from the upper left. No building, no person, no "
    "animal, no object, no outline, no text.")
FLAGS = (
    "Image 1 is the ground of a medieval town seen from above at an angle (an isometric view), a hand-painted gouache "
    "illustration in the manner of a Franco-Belgian comic background: grass, cobbled streets and a round cobbled "
    "square with a ring. The town has become a city: repave every cobbled street and the round square with dressed "
    "rectangular flagstones of warm grey limestone, laid in neat courses across the street, each slab its own tone, fine "
    "dark joints, the edges worn round, a little moss in the joints, each street edged by a kerb of darker grey stone "
    "blocks; the square paved in rings of the same slabs with one plain ring of darker stone, nothing in its centre. "
    "Each street keeps exactly its course and width; the square keeps exactly its place and size. Keep the grass, the "
    "stream and everything else exactly as it is. Same camera, scale, framing and soft light from the upper left; "
    "muted, low-contrast palette, the stone grey and warm, darker than the cobbles' highlights, never white, never "
    "cream, no gold, no colour inlay. No building, no person, no object, no outline, no text.")
PROMPTS = {"gravel": GRAVEL, "lawn": LAWN, "flags": FLAGS}


def filled(n):
    """Level n's land with what lies outside its alpha filled from the level's world tiles (context for the model)."""
    comp, o = C.composite(n, 2)
    x0, y0 = (C.AREA[0] - o[0]) * 2, (C.AREA[1] - o[1]) * 2
    world = comp[y0 : y0 + C.H, x0 : x0 + C.W]
    L = C.orig(n)
    a = L[..., 3:4] / 255
    return L[..., :3] * a + world * (1 - a)


def crop(img, c):
    x, y, w, h = c
    return img[y : y + h, x : x + w]


def prep(kind):
    WORK.mkdir(parents=True, exist_ok=True)
    if kind == "gravel":
        img, size = crop(filled(9), SC), SSEND
    elif kind == "lawn":
        img, size = filled(8), LSEND
    else:
        img, size = np.asarray(Image.open(P.WORK / "pave_c0.fit.png").convert("RGB"), float), P.SEND
    c = np.clip(img, 0, 255).astype(np.uint8)
    Image.fromarray(c).save(WORK / f"{kind}_hint.png")
    Image.fromarray(c).resize(size, Image.LANCZOS).save(WORK / f"{kind}_in.png")
    print("prep", kind, c.shape, size)


def paint(kind, c):
    size = {"gravel": SSEND, "lawn": LSEND, "flags": P.SEND}[kind]
    C.call(WORK / f"{kind}_c{c}.png", PROMPTS[kind], WORK / f"{kind}_in.png", size)


def keep(kind, c):
    ref = np.asarray(Image.open(WORK / f"{kind}_hint.png").convert("RGB"), float)
    h, w = ref.shape[:2]
    cand = np.asarray(Image.open(WORK / f"{kind}_c{c}.png").convert("RGB").resize((w, h), Image.LANCZOS), float)
    cand = P.register(ref, cand)
    Image.fromarray(np.clip(cand, 0, 255).astype(np.uint8)).save(WORK / f"{kind}.fit.png")
    print("kept", kind, c, "mean diff", np.round(np.abs(cand - ref).mean(), 2))


# ---- masks -----------------------------------------------------------------------------------------------------------

def heart():
    m = np.zeros((C.H, C.W), bool)
    m[P.CY : P.CY + P.CH, P.CX : P.CX + P.CW] = True
    return m


def full_of(fit, at):
    """A fitted crop laid into a land-sized canvas at `at` (x, y, w, h px)."""
    x, y, w, h = at
    out = np.zeros((C.H, C.W, 3))
    out[y : y + h, x : x + w] = fit[:h, :w]
    return out


def soft(m, f=4):
    """pave55's feather: a soft edge that never leaks outside the mask's grown edge."""
    s = np.clip(nd.gaussian_filter(m.astype(float), f), 0, 1) * m
    return np.maximum(s, nd.gaussian_filter(nd.binary_erosion(m, iterations=f).astype(float), f / 2))


def grow(m, i=3):
    return nd.binary_dilation(m, iterations=i)


def stream():
    return np.asarray(Image.open(C.FLAT / "f12.stream.png").convert("L")) > 127


def plots(n):
    """The plots painted inside the island (dark turned earth), off the grass: far from the lawn's median colour."""
    L = C.orig(n)
    g = (L[..., 3] > 250) & ~grow(C.band(n), 8) & ~grow(stream(), 8)
    med = np.median(L[..., :3][g], 0)
    d = np.abs(nd.gaussian_filter(L[..., :3], (6, 6, 0)) - med).sum(-1)
    return grow(d > 90, 8) & g


def lawn_mask(n):
    """Grass of level n: inside its alpha, off the walked bands, the stream and the plots, faded EDGE dp toward the
    island's edge."""
    L = C.orig(n)
    a = L[..., 3] > 250
    inner = nd.distance_transform_edt(a) / C.K
    fade = np.clip((inner - 1) / EDGE, 0, 1)
    off = ~grow(C.band(n), 10) & ~grow(stream(), 10) & ~plots(n)
    return nd.gaussian_filter(off.astype(float), 4) * fade * a


# ---- the levels ------------------------------------------------------------------------------------------------------

def apply():
    gravel = full_of(np.asarray(Image.open(WORK / "gravel.fit.png").convert("RGB"), float), SC)
    cob = full_of(np.asarray(Image.open(P.WORK / "pave_c0.fit.png").convert("RGB"), float), (P.CX, P.CY, P.CW, P.CH))
    flags = full_of(np.asarray(Image.open(WORK / "flags.fit.png").convert("RGB"), float), (P.CX, P.CY, P.CW, P.CH))
    star = full_of(np.asarray(Image.open(W66.WORK / "sq_c0.fit.png").convert("RGB"), float), (P.CX, P.CY, P.CW, P.CH))
    lawn = np.asarray(Image.open(WORK / "lawn.fit.png").convert("RGB"), float)
    g8 = lawn_mask(8) > 0.5
    lawn = (lawn - lawn[g8].mean(0)) * 0.9 + np.array(LAWN_MEAN)
    b9 = nd.binary_erosion(C.band(9), iterations=3)
    gravel += (C.orig(9)[..., :3][b9].mean(0) - gravel[b9].mean(0)) * GRAVEL_PULL
    sq = grow(P.square(), 3)
    avenue = P62.masks()[12]  # the square and its two arms to the gates
    H = heart()
    for n in range(1, 13):
        L = C.orig(n)
        rgb, al = L[..., :3].copy(), L[..., 3:4]
        opaque = (al[..., 0] > 250)
        if n >= 4:
            s = lawn_mask(n)[..., None]
            rgb = rgb * (1 - s) + lawn * s
        lay = []  # (painting, mask), in order
        if n >= 5:
            b = grow(C.band(n), 5)
            lay.append((gravel, b & ~H if n >= 7 else b))
        if n >= 7:
            lay.append((cob, (grow(C.band(n), 3) & H) | sq))  # with G8L-55's round cobbled square
        if n >= 10:
            lay.append((flags, (avenue if n == 10 else grow(C.band(n), 3) & H) | sq))
        if n == 12:
            lay.append((star, avenue))
        for paint_, m in lay:
            s = soft(m & opaque)[..., None]
            rgb = rgb * (1 - s) + paint_ * s
        C.save(n, rgb, al)
        print("land", n, [round(float(m.mean()), 4) for _, m in lay])


def prov():
    pp = C.GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-76 (docs/architecture/engine/g8-look/tracks/g8l-76/land76.py):"
    for n in range(4, 13):
        e = p[f"land-l{n:02d}.webp"]
        how = [" the grass given patches of damp, worn and dry turf from one OpenAI gpt-image-2.6-sunburst repaint of "
               "level 8's land (prompt LAWN there), pasted off the streets, stream and plots, faded toward the edge"]
        if n >= 5:
            how.append("streets gravelled with a set-stone kerb from one repaint of level 9's earth streets (GRAVEL)"
                       + (", outside the heart" if n >= 7 else ""))
        if n >= 7:
            how.append("the heart's streets cobbled (G8L-55's cobbles)")
        if n == 10:
            how.append("the square and its two arms in dressed flagstones from one repaint of the cobbled heart (FLAGS)")
        if n >= 11:
            how.append("every heart street and the square in dressed flagstones (FLAGS)")
        if n == 12:
            how.append("G8L-66's star square and avenue on top")
        e["how"] = e["how"].split(tag)[0] + tag + "; ".join(how)
        if "G8L-76" not in e.get("model", ""):
            e["model"] = e.get("model", "") + " + OpenAI gpt-image-2.6-sunburst (G8L-76)"
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    {"prep": lambda: prep(a[1]), "paint": lambda: paint(a[1], int(a[2])), "keep": lambda: keep(a[1], int(a[2])),
     "apply": apply, "prov": prov}[a[0]]()
