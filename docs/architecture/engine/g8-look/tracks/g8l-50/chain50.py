"""G8L-50: one land that grows. The twelve G8L-47 paintings (land-lNN.webp, kept untouched in WORK/orig) are chained
from level 12 down: level n is level n+1's land wherever nothing changes between them, and its own painting only under
the change mask of the pair (masks()), feathered, its colour pulled to its neighbour's by a smooth offset measured in a
ring around the mask. The mask comes from the data, never from the paintings: the island's alpha gained or lost (with
the rim band beside it), the walked bands that differ (road_earth, road_stones, road_paving), and the plots and fields that
appear at the next level (round 3's layers, oldplots.json). Then, the same
pixel function on every level so unchanged land stays unchanged: the paths brought to a warm beaten-earth brown.
Levels 1 and 3 lose the pasted foreground rectangle their ground alpha carried (fg-l01/fg-l03).

    U="uv run --no-project --with numpy --with pillow --with scipy python -I"
    PLAZA=0 npx tsx ../g8l-47/flat.ts <n> WORK/flat         # current masks, every level
    $U chain50.py masks            # WORK/masks/mNN.png, the change mask of the pair NN -> NN+1, area space, 2 px per dp
    $U chain50.py day              # content/village/paint/ground/land-lNN.webp
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50"
GROUND = ROOT / "content/village/paint/ground"
AREA = (-638, -230, 1156, 748)
K = 2
W, H = AREA[2] * K, AREA[3] * K
RIM = 32  # px: the rim band each side of an island edge that moved
BAND = 24  # px around a walked band that appears or goes (16 left a ghost of the next level's path edge)
FEATHER = 6  # px, the paste's soft edge, kept inside the mask
# the pasted foreground boxes of levels 1 and 3 (ground-paint.json dressings fg-l01, fg-l03), dp
FG = {1: (-180, 330, 300, 180), 3: (-180, 320, 410, 198)}
# the paths: a warm beaten earth, under the buildings' value (WOW rule 7)
PATH = {"value": 0.86, "warm": 1.35, "sat": 1.1}


def pgm(n, k):
    return np.asarray(Image.open(WORK / f"flat/f{n}.{k}.png").convert("L").resize((W, H), Image.BOX)) > 127


def band(n):
    return pgm(n, "earth") | pgm(n, "stones") | pgm(n, "paving")


def painting(n):
    """G8L-47's painting of level n (straight RGBA floats), its pasted foreground box cut off the alpha."""
    p = np.asarray(Image.open(WORK / f"orig/land-l{n:02d}.webp").convert("RGBA"), float)
    if n in FG:
        x, y, w, h = FG[n]
        box = np.zeros((H, W), bool)
        box[(y - AREA[1]) * K : (y - AREA[1] + h) * K, (x - AREA[0]) * K : (x - AREA[0] + w) * K] = True
        core = pgm(n, "lawn") | band(n) | pgm(n, "stream")
        near = nd.distance_transform_edt(~core) <= 24
        p[..., 3] *= np.where(box & ~near, 0, 1)
        # the cut edge softened like a painted rim
        p[..., 3] = np.minimum(p[..., 3], nd.gaussian_filter(p[..., 3], 1.5) * 1.2)
    return p


def mask(n):
    """The change mask of the pair n -> n+1, 0/1 over the area."""
    A, B = painting(n)[..., 3] > 127, painting(n + 1)[..., 3] > 127
    m = nd.binary_dilation(nd.binary_opening(A ^ B, iterations=2), iterations=RIM)
    m |= nd.binary_dilation(band(n) ^ band(n + 1), iterations=BAND)
    m |= nd.binary_dilation(plots(n + 1), iterations=12)
    return m & (A | B)


def plots(n):
    """The plots and fields that appear at level n (round 3's layers, which ran from their level to 12)."""
    m = np.zeros((H, W), bool)
    for e in json.loads((HERE / "oldplots.json").read_text()):
        if e["from"] != n:
            continue
        b = e["box"]
        x0, y0 = round((b["x"] - AREA[0]) * K), round((b["y"] - AREA[1]) * K)
        w, h = round(b["w"] * K), round(b["h"] * K)
        a = np.asarray(Image.open(GROUND / e["source"]).getchannel("A").resize((w, h), Image.BOX)) > 60
        ys, xs = slice(max(0, y0), min(H, y0 + h)), slice(max(0, x0), min(W, x0 + w))
        m[ys, xs] |= a[ys.start - y0 : ys.stop - y0, xs.start - x0 : xs.stop - x0]
    return m


def masks():
    (WORK / "masks").mkdir(exist_ok=True)
    for n in range(1, 12):
        m = mask(n)
        Image.fromarray((m * 255).astype(np.uint8)).save(WORK / f"masks/m{n:02d}.png")
        print(n, "->", n + 1, "mask share of the union", round(float(m.mean() / max(1e-9, ((painting(n)[..., 3] > 127) | (painting(n + 1)[..., 3] > 127)).mean())), 3))


def load_mask(n):
    return np.asarray(Image.open(WORK / f"masks/m{n:02d}.png")) > 127


def offset(ref, src, ring, sigma=30):
    """A smooth colour field taking src to ref, measured where ring is true (normalised convolution)."""
    w = ring.astype(float)
    num = nd.gaussian_filter((ref - src) * w[..., None], (sigma, sigma, 0))
    den = nd.gaussian_filter(w, sigma)[..., None]
    far = nd.gaussian_filter((ref - src) * w[..., None], (4 * sigma, 4 * sigma, 0)) / np.maximum(
        nd.gaussian_filter(w, 4 * sigma)[..., None], 1e-6)
    t = np.clip(den / 0.05, 0, 1)
    return t * num / np.maximum(den, 1e-6) + (1 - t) * far


def warm_paths(rgb, n):
    """Paths: warmer and a little darker, weighted by how road-coloured a pixel is near a walked band. A pixel function
    of the colour and of the level's band (the band only differs inside the pair's mask), so shared land stays shared."""
    near = nd.gaussian_filter(nd.binary_dilation(band(n), iterations=10).astype(float), 3)
    lum = rgb @ [0.299, 0.587, 0.114]
    warm = rgb[..., 0] - rgb[..., 2]
    # road-ness: brighter than the meadow and warm (the meadow's lum is ~70 to 95, the paths ~120 to 160)
    r = np.clip((lum - 100) / 25, 0, 1) * np.clip((warm - 10) / 20, 0, 1) * near
    y = lum[..., None]
    c = rgb - y
    c = c * PATH["sat"] + np.array([1.0, 0.25, -1.0]) * (PATH["warm"] - 1) * 18
    tgt = y * PATH["value"] + c
    return rgb + (tgt - rgb) * r[..., None]


def day():
    R = painting(12)
    out = {12: R}
    for n in range(11, 0, -1):
        P = painting(n)
        m = load_mask(n)
        inside = nd.binary_erosion(m, iterations=2 * FEATHER)
        S = np.clip(nd.gaussian_filter(inside.astype(float), FEATHER), 0, 1)
        S[R[..., 3] < 128] = 1  # nothing of n+1 there
        S *= m
        both = (P[..., 3] > 250) & (R[..., 3] > 250)
        ring = nd.binary_dilation(m, iterations=40) & ~m & both
        off = offset(R[..., :3], P[..., :3], ring)
        rgb = R[..., :3] * (1 - S[..., None]) + (P[..., :3] + off) * S[..., None]
        R = np.dstack([rgb, P[..., 3]])
        out[n] = R
        print("chained", n, "own painting share", round(float(S[P[..., 3] > 127].mean()), 3))
    for n, R in out.items():
        rgb = warm_paths(R[..., :3], n)
        al = R[..., 3:4]
        o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)
    prov()


def prov():
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-50 (docs/architecture/engine/g8-look/tracks/g8l-50/chain50.py):"
    for n in range(1, 13):
        e = p[f"land-l{n:02d}.webp"]
        e["how"] = e["how"].split(tag)[0] + tag + (
            " chained from level 12 down, this level's own painting kept only under the change mask of the pair "
            f"{n} -> {n + 1} (island edge, walked bands, plots), feathered and colour-matched, level {n + 1}'s land "
            "everywhere else; paths warmed to beaten earth" if n < 12 else " paths warmed to beaten earth")
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


def camp():
    """Level 1's camp pad (camp.webp, a round 3 dressing) pulled into the land: its earth matched (mean and spread per
    channel) to level 1's own paths and a little quieter, its edge feathered over ~6 dp so it no longer reads pasted."""
    c = np.asarray(Image.open(WORK / "orig/camp.webp").convert("RGBA"), float)
    L = np.asarray(Image.open(GROUND / "land-l01.webp").convert("RGBA"), float)
    road = nd.binary_erosion(band(1), iterations=4) & (L[..., 3] > 250)
    ref = L[..., :3][road]
    m = c[..., 3] > 200
    out = c[..., :3].copy()
    for ch in range(3):
        cm, cs = c[..., ch][m].mean(), c[..., ch][m].std()
        out[..., ch] = ref[:, ch].mean() + (c[..., ch] - cm) * min(1.0, ref[:, ch].std() / cs) * 0.9
    y = (out @ [0.299, 0.587, 0.114])[..., None]
    out = y + (out - y) * 0.85
    a = c[..., 3] / 255
    inner = nd.distance_transform_edt(a > 0.5)
    a = a * np.clip(inner / 14, 0, 1)
    a = nd.gaussian_filter(a, 2.5)
    o = np.dstack([np.clip(out, 0, 255), np.clip(a * 255, 0, 255)]).astype(np.uint8)
    o[o[..., 3] == 0, :3] = 0
    Image.fromarray(o, "RGBA").save(GROUND / "camp.webp", "WEBP", quality=90, method=6, exact=True)
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-50 (chain50.py camp):"
    p["camp.webp"]["how"] = p["camp.webp"]["how"].split(tag)[0] + tag + (
        " colours matched to level 1's painted paths and desaturated x0.85, edge feathered 7 dp")
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")
    print("camp", ref.mean(0).round(1))


if __name__ == "__main__":
    {"masks": masks, "day": day, "camp": camp}[sys.argv[1]]()
