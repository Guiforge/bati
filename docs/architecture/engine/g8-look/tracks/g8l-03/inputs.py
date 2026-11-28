"""G8L-03: the Klein inputs, painted in context on the engine's own layers (layers.ts, 2048 px over the ground area).

    uv run --no-project --with numpy --with pillow --with scipy python inputs.py [levels...]
Writes ~/.cache/bati-g8l-03/inputs/:
  interior.png   the level 12 lawn as one flat green with small hard-edged drifts of three close greens (no soft blotch
                 to copy), the stream as drawn; fields and plots are left to the rim jobs
  rim-lNN.png    level N's island flat green, its bays closed, a thin edge band in four kinds (hedge, dry-stone wall,
                 rail fence, tall grass) along the closed outline, a calm lighter patch under the plot of each building
                 that first stands at N, the fields as drawn (from level 4); level 1 also carries the dressing shapes
  masks-lNN.npz  the masks the cut (cut.py) needs: island, closed island, band in/out, dressing
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
CACHE = pathlib.Path.home() / ".cache" / "bati-g8l-03"
OUT = CACHE / "inputs"
SIZE = (2048, 1328)
AREA = {"x": -638, "y": -230, "w": 1156, "h": 748}
SX, SY = SIZE[0] / AREA["w"], SIZE[1] / AREA["h"]
INTERIOR = np.array((84, 106, 50))
DRIFTS = [(-5, -4, -2), (0, 0, 0), (5, 5, 2)]  # three close greens, hard-edged
PLOT = np.array((104, 122, 66))  # a little lighter, calm
KINDS = {  # the edge band's kinds and their flat colours: light, never a black wall
    "hedge": (66, 92, 42), "stone": (138, 132, 116), "grass": (122, 128, 66), "fence": (122, 128, 66)}
FENCE = (96, 70, 44)
BAND_IN, BAND_OUT = 14, 8  # px: about one fortieth of a cell row inside, a little past the outline outside
BAY = 100  # px closing radius: bays narrower than about a cell and a quarter are filled with meadow


def A(p):
    return np.asarray(Image.open(p).convert("RGBA").resize(SIZE, Image.NEAREST))


def px(pt):
    return ((pt[0] - AREA["x"]) * SX, (pt[1] - AREA["y"]) * SY)


def cell_dp(gx, gy):
    return ((gx - gy) * 24.0, (gx + gy) * 12.0)


def diamond(corner, size, grow=0.0):
    gx, gy = corner[0] - grow, corner[1] - grow
    w, d = size[0] + 2 * grow, size[1] + 2 * grow
    return [px(cell_dp(*c)) for c in ((gx, gy), (gx + w, gy), (gx + w, gy + d), (gx, gy + d))]


def layers(n):
    b = CACHE / "layers" / f"l{n:02d}"
    lawn = A(b / "lawn.png")
    island = lawn[..., 3] > 127
    r, g, bl = (lawn[..., k].astype(int) for k in range(3))
    stream = island & (bl > g + 20)
    return {"world": A(b / "world.png")[..., :3].astype(float), "lawn": lawn, "island": island, "stream": stream,
            "fields": A(b / "fields.png")[..., 3] > 127, "roads": A(b / "roads.png")[..., 3] > 127}


def noise(seed, sigma):
    z = nd.gaussian_filter(np.random.default_rng(seed).standard_normal(SIZE[::-1]), sigma)
    return (z - z.mean()) / z.std()


def keep_code(out, L, fields=True):
    keep = nd.binary_dilation(L["stream"], iterations=2) | (L["fields"] & fields)
    out[keep] = L["lawn"][..., :3][keep]
    return out


def poly_mask(polys):
    img = Image.new("L", SIZE, 0)
    d = ImageDraw.Draw(img)
    for p in polys:
        d.polygon(p, fill=255)
    return np.asarray(img) > 0


def closed(island):
    """Closing by BAY px through distance maps (exact discs, fast), then holes filled."""
    grown = nd.distance_transform_edt(~np.pad(island, BAY)) <= BAY
    c = (nd.distance_transform_edt(grown) > BAY)[BAY:-BAY, BAY:-BAY]
    return nd.binary_fill_holes(c | island)


def band(shape, seed):
    wob = noise(seed, 10)
    d_in, d_out = nd.distance_transform_edt(shape), nd.distance_transform_edt(~shape)
    inner = shape & (d_in < BAND_IN + 4 * wob)
    outer = ~shape & (d_out < BAND_OUT + 3 * wob)
    return inner, outer


def plots(level):
    data = json.loads((CACHE / "plots.json").read_text())[str(level)]
    return {b["id"].removeprefix("building:"): b for b in data["buildings"]}


def interior():
    L = layers(12)
    out = L["world"].copy()
    z = noise(12, 16)
    cls = np.digitize(z, [-0.45, 0.55])  # three drifts, small and hard-edged: grass kinds, not light pools
    for k, dv in enumerate(DRIFTS):
        m = L["island"] & (cls == k)
        out[m] = INTERIOR + dv
    # no plots and no fields here: both come as dressing from the level that brings them (rim jobs)
    out = keep_code(out, L, fields=False)
    Image.fromarray(out.astype(np.uint8)).save(OUT / "interior.png")
    np.savez_compressed(OUT / "masks-interior.npz", island=L["island"])


def plot_patches(n):
    """The calm, lighter ground under the plots of the buildings that first stand at level n: each footprint grown by
    a third of a cell, corners rounded and the edge a little ragged, so it reads as trodden ground, not a tile."""
    first = json.loads((CACHE / "plots.json").read_text())
    before = {b["id"] for b in first.get(str(n - 1), {"buildings": []})["buildings"]}
    new = [b for b in first[str(n)]["buildings"] if b["id"] not in before]
    m = poly_mask([diamond(b["corner"], b["size"], 0.33) for b in new]) if new else np.zeros(SIZE[::-1], bool)
    return (nd.gaussian_filter(m.astype(float), 7) + 0.12 * noise(300 + n, 3)) > 0.5


# The level 1 to 3 dressing, flat shapes in cells, painted in the level 1 job only. Two groups by level range, each cut
# to its own source: "l01" on cells free at level 1 only, "l01-03" on cells free at levels 1, 2 and 3 (no road, stream,
# object or plot over them: free.py). Stakes mark the plots of buildings still to come.
DRESS = {
    "l01": {"beds": [((8, 4), (2, 1))], "logs": [((5, 6), 0.45), ((8, 12), -0.4)], "stumps": [(6, 4), (4, 6), (13, 16)],
            "staked": ["forge", "fountain"]},
    "l01-03": {"beds": [((7, 4), (1, 2)), ((10, 4), (1, 1))], "logs": [((5, 14.5), 0.45), ((11, 16), -0.4)],
               "stumps": [(3, 6), (3, 11), (8, -2), (12, 17), (10, 16)], "staked": []},
}


def dressing(n, out):
    """Draws the groups on the input; returns it and each group's mask (the shapes, grown a little)."""
    img = Image.fromarray(out.astype(np.uint8))
    d = ImageDraw.Draw(img)
    masks = {}
    if n != 1:
        return out, masks
    all_plots = plots(12)
    for name, g in DRESS.items():
        polys = []
        for corner, size in g["beds"]:
            poly = diamond(corner, size, -0.08)
            d.polygon(poly, fill=(92, 62, 38))
            for t in np.linspace(0.15, 0.85, 5):  # furrows along gx
                a = [poly[0][i] + (poly[3][i] - poly[0][i]) * t for i in (0, 1)]
                b = [poly[1][i] + (poly[2][i] - poly[1][i]) * t for i in (0, 1)]
                d.line([tuple(a), tuple(b)], fill=(64, 42, 26), width=2)
            # drawn as sent in attempt 1, but kept out of the cut: Klein painted every bed as a plank deck
        for (gx, gy), ang in g["logs"]:
            cx, cy = px(cell_dp(gx + .5, gy + .5))
            dx, dy = 22 * np.cos(ang), 22 * np.sin(ang) / 2
            for o in (-5, 0, 5):
                d.line([(cx - dx, cy - dy + o), (cx + dx, cy + dy + o)], fill=(120, 84, 50), width=6)
            polys.append([(cx - dx - 5, cy - dy - 10), (cx + dx + 5, cy + dy - 10), (cx + dx + 5, cy + dy + 10), (cx - dx - 5, cy - dy + 10)])
        for gx, gy in g["stumps"]:
            cx, cy = px(cell_dp(gx + .5, gy + .5))
            d.ellipse([cx - 9, cy - 5, cx + 9, cy + 5], fill=(150, 116, 74), outline=(80, 54, 32), width=2)
            polys.append([(cx - 12, cy - 8), (cx + 12, cy - 8), (cx + 12, cy + 8), (cx - 12, cy + 8)])
        ring = []
        for bid in g["staked"]:
            poly = diamond(all_plots[bid]["corner"], all_plots[bid]["size"], -0.1)
            d.line(poly + [poly[0]], fill=(214, 204, 170), width=2)
            for (x, y) in poly:
                d.rectangle([x - 2, y - 6, x + 2, y + 2], fill=(96, 70, 44))
            ring.append(poly_mask([poly]) & ~nd.binary_erosion(poly_mask([poly]), iterations=5))
        m = poly_mask(polys) if polys else np.zeros(SIZE[::-1], bool)
        for r in ring:
            m |= nd.binary_dilation(r, iterations=4)
        masks[name] = nd.binary_dilation(m, iterations=3)
    return np.asarray(img).astype(float), masks


def rim(n):
    L = layers(n)
    out = L["world"].copy()
    shape = closed(L["island"])
    out[shape] = INTERIOR
    inner, outer = band(shape, 100 + n)
    z = noise(200 + n, 45)
    q = np.quantile(z[inner | outer], [0.35, 0.6, 0.8])
    kind = np.digitize(z, q)  # 0 hedge, 1 stone, 2 grass, 3 fence
    bm = inner | outer
    for k, name in enumerate(KINDS):
        out[bm & (kind == k)] = KINDS[name]
    # the rail fence: a thin dark line along the outline with posts, inside the fence stretches
    edge = shape & ~nd.binary_erosion(shape, iterations=3) & (kind == 3)
    out[edge] = FENCE
    pl = plot_patches(n) & shape
    out[pl] = PLOT
    out = keep_code(out, L)
    out, dress = dressing(n, out)
    Image.fromarray(out.astype(np.uint8)).save(OUT / f"rim-l{n:02d}.png")
    np.savez_compressed(OUT / f"masks-l{n:02d}.npz", island=L["island"], shape=shape, inner=inner, outer=outer,
                        stream=L["stream"], roads=L["roads"], plots=pl, fields=L["fields"], **{f"dress_{k}": v for k, v in dress.items()})


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    args = sys.argv[1:] or ["interior", *map(str, range(1, 11))]
    for a in args:
        interior() if a == "interior" else rim(int(a))
