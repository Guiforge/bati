"""G8L-11: the land around the village, painted per band (levels 1-3, 4-8, 9-12) on the 12 terrain tiles.

    uv run --no-project --with numpy --with pillow --with scipy python land.py <step> [band]

Steps, in order (band is 1, 4 or 9: the first level of the band):
  blockout B   the land plan of band B at 2 px per dp over the whole terrain (x -930..841, y -1850..2143 dp): parcels of
               meadow, heath, wood, fields and pasture, hedgerows, tracks leaving the frame, the river on the stream's
               line (y = 60 - x / 2), the outer edge darkened into the floor colour; from band 4 the farms stamp
               (the old t4-6 tiles) laid in. Seeded, so every band shares one parcel plan.
  capture B    the real scene at level B with the blockout as terrain and the forest masses blanked, rendered by
               `engine png --crop` tile by tile and stitched, the day veil laid over the part the crop leaves unveiled
               (the app veils the whole mount). The terrain and forest files are put back from git afterwards.
  inputs B     the Klein inputs cut from the capture: whole (1360 x 3072), top and bottom (2048 x 1888 / 2032).
  compose B c  the kept candidates (whole, top, bottom, a letter each) laid together: the whole painting's low
               frequencies, the crops' detail where they reach, feathered; graded darker and quieter away from the
               village; the farms stamp pasted back from band 4; pre-compensated for the day veil; cut to the tiles.
Work files live in ~/.cache/bati-g8l-11 (outside the repo).
"""
import json, pathlib, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache" / "bati-g8l-11"
SOL = ROOT / "assets/images/village/iso/sol"
FORET = ROOT / "assets/images/village/iso/foret"
LAYOUT = json.loads((ROOT / "content/village/map/layout.json").read_text())
K = 2  # px per dp of every world image here
X0, Y0, WD, HD = -930, -1850, 1771, 3993  # the terrain's extent in map dp (G8L-11: every pan and the pinch floor)
GROUND = (-638, -230, 1156, 748)  # groundArea: the veil's pose in a crop render
CREAM = np.array([242, 226, 180], float)
VEIL = 0.2948  # 1 - (1 - 0.18)(1 - 0.14): isoJourVoile and the wash
FLOOR = np.array([36, 58, 48], float)  # isoForetSol, the mount's colour past the terrain
TILE_PX = (1257, 2124)  # 591 x 999 dp at 2.13 px per dp, fewer pixels than the 1656 x 1614 tiles it replaces
EDGE_VEIL = 0.42
EDGE_COLOUR = np.array([164, 148, 115], float)
BANDS = {1: "", 4: ".t4-8", 9: ".t9-12"}
JOBS = {  # dp box of each Klein input and its pixel size
    "whole": ((X0, Y0, WD, HD), (1360, 3072)),
    "top": ((-580, -836, 1180, 1086), (2048, 1888)),
    "bottom": ((-580, 150, 1180, 1167), (2048, 2032)),
    "river": ((200, -480, 641, 560), (2048, 1792)),  # G8L-11b: the river from the island to the right edge
}


def grid():
    """Map dp and grid coordinates of every pixel of a world image."""
    ys, xs = np.mgrid[0 : HD * K, 0 : WD * K].astype(np.float32)
    x = xs / K + X0
    y = ys / K + Y0
    return x, y, y / 24 + x / 48, y / 24 - x / 48


def noise(shape, sigma, seed):
    r = np.random.default_rng(seed).standard_normal(shape).astype(np.float32)
    n = nd.gaussian_filter(r, sigma)
    return n / (n.std() + 1e-6)


def island_distance(level):
    """Grid distance from each cell to the island of `level` (the cells whose join level is at most it)."""
    lv = LAYOUT["levels"]
    o, s = LAYOUT["origin"], LAYOUT["size"]
    pad = 120
    on = np.zeros((s + 2 * pad, s + 2 * pad), bool)
    for j, row in enumerate(lv):
        for i, v in enumerate(row):
            if v is not None and v <= level:
                on[j + pad, i + pad] = True
    d = nd.distance_transform_edt(~on)
    return d, o - pad  # d[gy - base, gx - base]


def sample_cells(field, base, gx, gy):
    i = np.clip(np.floor(gx).astype(int) - base, 0, field.shape[1] - 1)
    j = np.clip(np.floor(gy).astype(int) - base, 0, field.shape[0] - 1)
    return field[j, i]


def parcels(seed=11):
    """A recursive split of the grid around the village into rectangles (gx0, gy0, gx1, gy1), each with its own draw."""
    rng = np.random.default_rng(seed)
    out = []

    def split(a, b, c, d):
        w, h = c - a, d - b
        if (w <= 6 and h <= 6) or (w <= 10 and h <= 10 and rng.random() < 0.4):
            out.append((a, b, c, d, rng.random(), rng.random()))
            return
        if w >= h:
            m = a + int(w * rng.uniform(0.35, 0.65))
            split(a, b, m, d)
            split(m, b, c, d)
        else:
            m = b + int(h * rng.uniform(0.35, 0.65))
            split(a, b, c, m)
            split(a, m, c, d)

    split(-100, -100, 110, 110)
    return out


# land kinds and their colours in the file (before the veil)
KINDS = {
    "meadow": (86, 94, 58),
    "pasture": (100, 108, 64),
    "heath": (86, 82, 64),
    "wood": (40, 56, 40),
    "wheat": (146, 126, 76),
    "plough": (98, 78, 58),
    "crop": (82, 96, 56),
}


def kind_of(band, r, d, near):
    """The land of a parcel: r its draw, d its distance from the village (1 at the frame's reach), near: by the island."""
    if near:
        table = [("meadow", 0.6), ("heath", 0.78), ("wood", 1.0)]
    elif band == 1:
        table = [("meadow", 0.5), ("heath", 0.65), ("wood", 1.0)] if d < 1 else [("heath", 0.3), ("meadow", 0.58), ("wood", 1.0)]
    elif band == 4:
        table = ([("wheat", 0.18), ("plough", 0.3), ("crop", 0.42), ("pasture", 0.6), ("heath", 0.75), ("wood", 1.0)] if d < 1
                 else [("heath", 0.3), ("meadow", 0.5), ("pasture", 0.58), ("wood", 1.0)])
    else:
        table = ([("wheat", 0.22), ("plough", 0.36), ("crop", 0.5), ("pasture", 0.7), ("meadow", 0.8), ("wood", 1.0)] if d < 1.1
                 else [("heath", 0.25), ("meadow", 0.4), ("crop", 0.5), ("pasture", 0.58), ("wood", 1.0)])
    return next(k for k, t in table if r < t)


def crowns(shape, mask, seed, r_dp=(5, 9), per=70):
    """Tree crowns stamped on a dark floor where `mask` holds: lit on the upper left, shaded below, so a painter reads wood."""
    rng = np.random.default_rng(seed)
    h, w = shape
    out = np.zeros(shape, np.float32)
    lit = np.zeros(shape, np.float32)
    n = int(mask.sum() / (K * K * per))
    ys, xs = np.nonzero(mask)
    if not len(ys):
        return out, lit
    pick = rng.integers(0, len(ys), n)
    for i in pick:
        r = rng.uniform(*r_dp) * K
        y0, x0 = ys[i], xs[i]
        a0, a1 = int(max(0, y0 - r)), int(min(h, y0 + r + 1))
        b0, b1 = int(max(0, x0 - r)), int(min(w, x0 + r + 1))
        yy, xx = np.mgrid[a0:a1, b0:b1]
        d = ((yy - y0) ** 2 + ((xx - x0) * 0.9) ** 2) / (r * r)
        disc = d < 1
        out[a0:a1, b0:b1] = np.maximum(out[a0:a1, b0:b1], disc.astype(np.float32))
        hl = np.clip(1 - (((yy - y0 + 0.4 * r) ** 2 + (xx - x0 + 0.35 * r) ** 2) / (0.55 * r) ** 2), 0, 1) * disc
        lit[a0:a1, b0:b1] = np.maximum(lit[a0:a1, b0:b1], hl)
    return out, lit


def blockout(band):
    x, y, gx, gy = grid()
    shape = x.shape
    centre = np.sqrt(((x + 40) / 640) ** 2 + ((y - 160) / 860) ** 2)
    plan = parcels()
    cells = np.full((210, 210), -1, np.int32)  # [gy + 100, gx + 100]
    for n, (a, b, c, d, *_ ) in enumerate(plan):
        cells[b + 100 : d + 100, a + 100 : c + 100] = n
    names = list(KINDS)
    dist, base = island_distance(band)
    kid = np.zeros(len(plan), np.int32)
    tone = np.zeros(len(plan), np.float32)
    axis = np.zeros(len(plan), bool)
    for n, (a, b, c, d, r, r2) in enumerate(plan):
        cx, cy = ((a + c) / 2 - (b + d) / 2) * 24, ((a + c) / 2 + (b + d) / 2) * 12
        dc = np.hypot((cx + 40) / 640, (cy - 160) / 860)
        sub = dist[max(0, b - base) : max(0, d - base), max(0, a - base) : max(0, c - base)]
        near_p = sub.size > 0 and np.median(sub) < 5
        kid[n] = names.index(kind_of(band, r, dc, near_p))
        tone[n] = 0.93 + 0.14 * r2
        axis[n] = r2 < 0.5
    tilled = np.array([names.index(k) for k in ("wheat", "plough", "crop")])
    # wild land gets ragged edges (the grid warped by about a cell), tilled land keeps straight ones
    wx, wy = 1.3 * noise(shape, 30, 31), 1.3 * noise(shape, 30, 32)
    def lookup(u, v):
        return cells[np.clip(np.floor(v).astype(int) + 100, 0, 209), np.clip(np.floor(u).astype(int) + 100, 0, 209)]
    straight = lookup(gx, gy)
    ragged = lookup(gx + wx, gy + wy)
    st_tilled = np.isin(kid[straight], tilled)
    pid = np.where(st_tilled, straight, ragged)
    pid = np.where(np.isin(kid[pid], tilled) & ~st_tilled, straight, pid)
    palette = np.array([KINDS[k] for k in names], np.float32)
    k_px = kid[pid]
    img = palette[k_px] * tone[pid][..., None]
    furrowed = np.isin(k_px, tilled)
    ax = np.where(axis[pid], gx, gy)
    stripes = (np.sin(ax * np.pi * 2 * 2.2) > 0.2).astype(np.float32)
    img *= (1 - 0.13 * stripes * furrowed)[..., None]
    # mottling: drifts and tufts
    img *= (1 + 0.06 * noise(shape, 8, 1) + 0.05 * noise(shape, 1.5, 2))[..., None]
    heath = k_px == names.index("heath")
    blot = noise(shape, 3, 33) > 0.4
    img[heath & blot] = np.array([70, 80, 50], np.float32)
    wood = k_px == names.index("wood")
    # a strip of grass round every tilled parcel
    margin = furrowed & ~nd.binary_erosion(furrowed, iterations=3 * K)
    img[margin] = np.array(KINDS["meadow"], np.float32) * 1.05
    # tufts, clods and flowers on the open land: what a painter turns into texture
    rng = np.random.default_rng(51)
    open_land = ~wood
    def specks(per_dp2, colour, size, seed):
        n = int(shape[0] * shape[1] / (K * K) / per_dp2)
        r = np.random.default_rng(seed)
        ii, jj = r.integers(0, shape[0], n), r.integers(0, shape[1], n)
        m = np.zeros(shape, bool)
        m[ii, jj] = True
        if size > 1:
            m = nd.binary_dilation(m, structure=np.ones((size, size + 1), bool))
        m &= open_land
        img[m] = img[m] * 0.4 + np.array(colour, np.float32) * 0.6
    specks(22, (52, 60, 34), 2, 52)
    specks(40, (120, 124, 78), 2, 53)
    specks(400, (200, 190, 120), 1, 54)
    specks(700, (150, 120, 170), 1, 55)
    # hedgerows: on the edges of tilled and pasture parcels, half of them, as a line of small crowns
    edge = (straight != np.roll(straight, 2, 0)) | (straight != np.roll(straight, 2, 1))
    open_ = np.isin(kid[straight], [*tilled, names.index("pasture")])
    keep = np.isin(straight, [i for i, p in enumerate(plan) if p[5] < 0.6])
    hedge_line = nd.binary_dilation(edge, iterations=2) & open_ & keep & ~wood
    # wood and hedges as crowns
    disc, lit = crowns(shape, wood, 41)
    hd, hl = crowns(shape, hedge_line, 42, (2.5, 4.5), 8)
    disc, lit = np.maximum(disc, hd), np.maximum(lit, hl)
    under = np.array([30, 42, 30], np.float32)
    canopy = np.array([52, 74, 44], np.float32) * (0.9 + 0.2 * noise(shape, 12, 43)[..., None].clip(-1, 1))
    tree = disc[..., None] * (canopy * (0.8 + 0.5 * lit[..., None]))
    img = np.where(wood[..., None], under, img)
    img = img * (1 - disc[..., None]) + tree
    # tracks leaving the frame
    def track(points, width_dp, seed):
        pts = np.array(points, float)
        t = np.linspace(0, 1, 400)
        seg = np.interp(t * (len(pts) - 1), np.arange(len(pts)), np.arange(len(pts)))
        px = np.interp(seg, np.arange(len(pts)), pts[:, 0])
        py = np.interp(seg, np.arange(len(pts)), pts[:, 1])
        wob = noise((400,), 25, seed) * 6
        px = px + wob
        m = np.zeros(shape, bool)
        ii = ((py - Y0) * K).astype(int)
        jj = ((px - X0) * K).astype(int)
        ok = (ii >= 0) & (ii < shape[0]) & (jj >= 0) & (jj < shape[1])
        m[ii[ok], jj[ok]] = True
        m = nd.binary_dilation(m, iterations=int(width_dp * K / 2))
        return m
    tracks = [
        ([(-610, 90), (-700, 70), (-760, 30), (-900, 0), (-1000, -20)], 8, 22),
        ([(500, 190), (600, 240), (700, 260), (900, 300)], 8, 23),
        ([(-450, -120), (-560, -260), (-640, -420), (-720, -620), (-1000, -800)], 7, 24),
    ]
    # G8L-11b: the north track (a ruler line over the top fields) and band 1's south track (a pale seam in the woods)
    # are gone: a track painted on its own, with nothing to lead to, reads as a stripe
    if band != 1:
        tracks.append(([(15, 900), (20, 1040), (30, 1180), (10, 1400), (40, 1800), (20, 2200)], 10, 25))
    tr = np.zeros(shape, bool)
    for p, w, s in tracks:
        tr |= track(p, w, s)
    img[tr] = np.array([146, 120, 84], np.float32) * (1 + 0.06 * noise(shape, 1.5, 7)[tr, None])
    # the river: centre y = 60 - x / 2, meandering away from the stream's ends
    across = river_across(x, y)
    # G8L-11b: as narrow as the engine's stream where they meet (about 8 dp of water), a little wider away from it
    near_x = np.clip(np.maximum(x - 260, -420 - x) / 300, 0, 1)
    water = np.abs(across) < 4.5 + 3 * near_x
    bank = (np.abs(across) < 9 + 4 * near_x) & ~water
    img[bank] = np.array([70, 66, 46], np.float32)
    img[water] = np.array([64, 104, 132], np.float32) * (1 + 0.08 * noise(shape, 2, 9)[water, None])
    # the farms stamp, from band 4
    if band >= 4:
        stamp = old_world(".t4-6")
        sm = stamp_mask(shape)
        # toned to the meadow around it, a touch more contrast: the old stamp was painted light for the veil
        inner = sm > 0.99
        mu = stamp[inner].mean(0)
        stamp = (stamp - mu) * 1.1 + np.array(KINDS["meadow"], np.float32) * 1.08
        img = img * (1 - sm[..., None]) + stamp * sm[..., None]
    # darker and quieter away from the village, into the floor colour at the terrain's edge
    fade = np.clip((centre - 0.85) / 0.9, 0, 1) ** 1.2
    img *= (1 - 0.35 * fade)[..., None]
    edge_d = np.minimum.reduce([x - X0, X0 + WD - x, y - Y0, Y0 + HD - y])
    e = np.clip(1 - edge_d / 90, 0, 1)[..., None]
    img = img * (1 - e) + FLOOR * e
    out = WORK / f"blockout-{band}.png"
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out)
    print(out)


def river_across(x, y):
    """Signed distance (dp) across the river: centre y = 60 - x / 2, meandering away from the engine stream's ends."""
    off = y - (60 - x / 2)
    away = np.clip((np.maximum(x - 260, -420 - x)) / 160, 0, 1)
    mea = away * (22 * np.sin(x / 85) + 10 * noise((1, WD * K), 40, 8)[0])
    return (off - mea) * 0.894  # perpendicular distance for a slope of -1/2


def old_world(suffix):
    """The current terrain tiles of a variant suffix (base where a place has none), as one world image at K."""
    out = np.zeros((HD * K, WD * K, 3), np.float32)
    base = json.loads(subprocess.run(["/usr/bin/git", "-C", str(ROOT), "show", f"{BASE_REV}:content/village/map/layout.json"],
                                     capture_output=True, check=True).stdout)
    for t in base["terrain"]:
        r = t["rect"]
        art = t["art"]
        for v in t.get("variants", []):
            if v["art"].endswith(suffix):
                art = v["art"]
        src = git_bytes(f"assets/images/village/iso/sol/{art}.webp", suffix)
        a = np.asarray(src.convert("RGB").resize((r["w"] * K, r["h"] * K), Image.LANCZOS), np.float32)
        i, j = (r["y"] - Y0) * K, (r["x"] - X0) * K
        h, w = min(a.shape[0], out.shape[0] - i), min(a.shape[1], out.shape[1] - j)
        out[i : i + h, j : j + w] = a[:h, :w]
    return out


BASE_REV = "0423c9281"  # the tiles as G8L-11 found them


def git_bytes(rel, _):
    import io
    data = subprocess.run(["/usr/bin/git", "-C", str(ROOT), "show", f"{BASE_REV}:{rel}"], capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(data))


def stamp_mask(shape):
    """The farms of the old t4-6 stamp (x -300..340, y 330..960 dp, its dark corners left out), feathered 70 dp inside."""
    x, y, *_ = grid()
    d = np.minimum.reduce([x + 300, 340 - x, y - 330, 960 - y])
    return np.clip(d / 70, 0, 1).astype(np.float32)


# --- capture ------------------------------------------------------------------------------

def terrain_files():
    """Every terrain day file layout.json draws, with its place's rect."""
    out = []
    for t in LAYOUT["terrain"]:
        for art in [t["art"], *[v["art"] for v in t.get("variants", [])]]:
            out.append((SOL / f"{art}.webp", t["rect"]))
    return out


SNAP = WORK / "snapshot"


def swap(world):
    """The blockout into every terrain day file, the forest masses blank; the files as they were kept in SNAP."""
    SNAP.mkdir(parents=True, exist_ok=True)
    for f in [*(f for f, _ in terrain_files()), *FORET.glob("*.webp")]:
        if f.exists():
            (SNAP / f.name).write_bytes(f.read_bytes())
    for f, r in terrain_files():
        i, j = (r["y"] - Y0) * K, (r["x"] - X0) * K
        tile = world.crop((j, i, j + r["w"] * K, i + r["h"] * K)).resize(TILE_PX, Image.LANCZOS)
        tile.save(f, quality=95)
    blank = Image.new("RGBA", (448, 384), (0, 0, 0, 0))
    for f in FORET.glob("*.webp"):
        if not f.name.endswith(".nuit.webp"):
            blank.save(f, lossless=True)


def restore():
    """Every file swap() changed back as it was (a file new since the base has no git copy, so not from git)."""
    for f in [*(f for f, _ in terrain_files()), *FORET.glob("*.webp")]:
        if (SNAP / f.name).exists():
            f.write_bytes((SNAP / f.name).read_bytes())


def capture(band, level=None, blockout_file=None, name=None):
    level = level or band
    world = Image.open(blockout_file or WORK / f"blockout-{band}.png").convert("RGB")
    out = np.zeros((HD * K, WD * K, 3), np.uint8)
    try:
        swap(world)
        for t in LAYOUT["terrain"]:
            r = t["rect"]
            f = WORK / "crop.png"
            gx, gy = t["tile"]
            subprocess.run(["npm", "run", "-s", "engine", "--", "png", "--level", str(level), "--light", "day", "--crop",
                            f"terrain:{t['art']}@{gx},{gy}", "--scale", str(K), "--out", str(f)], cwd=ROOT, check=True,
                           capture_output=True)
            a = np.asarray(Image.open(f).convert("RGB"))
            i, j = (r["y"] - Y0) * K, (r["x"] - X0) * K
            h, w = min(a.shape[0], out.shape[0] - i), min(a.shape[1], out.shape[1] - j)
            out[i : i + h, j : j + w] = a[:h, :w]
    finally:
        restore()
    x, y, *_ = grid()
    gxa, gya, gw, gh = GROUND
    outside = ~((x >= gxa) & (x < gxa + gw) & (y >= gya) & (y < gya + gh))
    o = out.astype(np.float32)
    # the crop veils only the ground area, with its vignette dark at the box's edge; past it, the same veil as at
    # the edge (fitted on the blockout: C = 0.576 B + (70, 63, 47)), so the input shows no box
    o[outside] = o[outside] * (1 - EDGE_VEIL) + EDGE_COLOUR * EDGE_VEIL
    path = WORK / f"{name or f'capture-{band}'}.png"
    Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(path)
    print(path)


def inputs(band, src=None, prefix=None):
    cap = Image.open(src or WORK / f"capture-{band}.png")
    for job, ((bx, by, bw, bh), size) in JOBS.items():
        box = ((bx - X0) * K, (by - Y0) * K, (bx + bw - X0) * K, (by + bh - Y0) * K)
        cap.crop(box).resize(size, Image.LANCZOS).save(WORK / f"{prefix or f'input-{band}'}-{job}.png")
    print("inputs", band)


# --- compose ------------------------------------------------------------------------------

def place(job, img):
    """A painted job back on the world grid at K: the image, and its weight (1 inside, feathered 60 dp at inner edges)."""
    (bx, by, bw, bh), _ = JOBS[job]
    a = np.asarray(img.convert("RGB").resize((bw * K, bh * K), Image.LANCZOS), np.float32)
    out = np.zeros((HD * K, WD * K, 3), np.float32)
    wgt = np.zeros((HD * K, WD * K), np.float32)
    i, j = (by - Y0) * K, (bx - X0) * K
    h, w = min(a.shape[0], out.shape[0] - i), min(a.shape[1], out.shape[1] - j)
    out[i : i + h, j : j + w] = a[:h, :w]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / K
    edges = []
    if bx > X0: edges.append(xx)
    if bx + bw < X0 + WD: edges.append(bw - xx)
    if by > Y0: edges.append(yy)
    if by + bh < Y0 + HD: edges.append(bh - yy)
    d = np.minimum.reduce(edges) if edges else np.full((h, w), 1e9, np.float32)
    wgt[i : i + h, j : j + w] = np.clip(d / 60, 0, 1)
    return out, wgt


def lowpass(a, sigma_dp=14):
    return np.stack([nd.gaussian_filter(a[..., c], sigma_dp * K) for c in range(3)], -1)


def compose(band, picks, cache=None, name=None):
    """picks: 'whole:c1,top:c0,bottom:c2'. The whole painting's low frequencies everywhere, each crop's detail where it reaches."""
    cache = pathlib.Path(cache) if cache else WORK.parent / "bati-art-loop" / "iso" / "g8l-11"
    chosen = dict(p.split(":") for p in picks.split(","))
    slug = name or f"band{band}"
    whole, _ = place("whole", Image.open(cache / f"{slug}-whole_{chosen['whole']}.png"))
    low = lowpass(whole)
    detail = whole - low
    acc = np.zeros_like(whole)
    wsum = np.zeros(whole.shape[:2], np.float32)
    for job in ("top", "bottom"):
        if job not in chosen:
            continue
        img, w = place(job, Image.open(cache / f"{slug}-{job}_{chosen[job]}.png"))
        d = img - lowpass(img)
        acc += d * w[..., None]
        wsum += w
    cw = np.clip(wsum, 0, 1)
    det = np.where(wsum[..., None] > 0, acc / np.maximum(wsum, 1e-6)[..., None], 0)
    world = low + det * cw[..., None] + detail * (1 - cw[..., None])
    return world


def grade(world):
    """Darker and quieter than the village away from it: value and saturation fall with the distance."""
    x, y, *_ = grid()
    centre = np.sqrt(((x + 40) / 640) ** 2 + ((y - 160) / 860) ** 2)
    f = np.clip((centre - 0.75) / 0.8, 0, 1)
    grey = world.mean(-1, keepdims=True)
    sat = 1 - 0.3 * f[..., None]
    world = grey + (world - grey) * sat
    world *= (1 - 0.22 * f)[..., None]
    edge_d = np.minimum.reduce([x - X0, X0 + WD - x, y - Y0, Y0 + HD - y])
    e = np.clip(1 - edge_d / 70, 0, 1)[..., None] ** 1.5
    # on screen the floor shows veiled, so the edge meets it veiled
    floor_seen = FLOOR * (1 - VEIL) + CREAM * VEIL
    return world * (1 - e) + floor_seen * e


def precompensate(world):
    return np.clip((world - VEIL * CREAM) / (1 - VEIL), 0, 255)


def cut(world, band, only=None, suffix=None):
    """The file world (pre-compensated) cut to the tile files of a band suffix."""
    img = Image.fromarray(np.clip(world, 0, 255).astype(np.uint8))
    sfx = BANDS[band] if suffix is None else suffix
    written = []
    for t in LAYOUT["terrain"]:
        if only and tuple(t["tile"]) not in only:
            continue
        r = t["rect"]
        i, j = (r["y"] - Y0) * K, (r["x"] - X0) * K
        tile = img.crop((j, i, j + r["w"] * K, i + r["h"] * K)).resize(TILE_PX, Image.LANCZOS)
        f = SOL / f"{t['art']}{sfx}.webp"
        tile.save(f, quality=86, method=6)
        written.append(f)
    return written


def main():
    step = sys.argv[1]
    band = int(sys.argv[2]) if len(sys.argv) > 2 else None
    if step == "blockout":
        blockout(band)
    elif step == "capture":
        capture(band)
    elif step == "restore":
        restore()
    elif step == "inputs":
        inputs(band)
    elif step == "extra":
        extra_inputs()
    else:
        sys.exit(f"unknown step {step}")



# --- the two extra jobs: the yards under the level 10-12 pieces, the fields of the island ------------------------

EXTRA = {  # slug: (capture it is cut from, dp box, Klein size)
    "yards9": ("capture-yards", (-600, -420, 700, 870), (1648, 2048)),
    "fields4": ("capture-4", (-520, 120, 400, 200), (1024, 512)),
}


def extra_inputs():
    if not (WORK / "capture-yards.png").exists():
        capture(9, level=12, name="capture-yards")
    for slug, (src, (bx, by, bw, bh), size) in EXTRA.items():
        cap = Image.open(WORK / f"{src}.png")
        box = ((bx - X0) * K, (by - Y0) * K, (bx + bw - X0) * K, (by + bh - Y0) * K)
        part = slug.rstrip("0123456789")
        cap.crop(box).resize(size, Image.LANCZOS).save(WORK / f"input-{slug}-{part}.png")
    print("extra inputs")
if __name__ == "__main__":
    main()
