"""G8L-11: the kept Klein candidates turned into terrain tiles, the per-level yards, the island's fields, and the JSON.

    uv run --no-project --with numpy --with pillow --with scipy python finish.py [bands|yards|fields|json|all]
PICK names the candidate kept per job (by eye, report.md says why). Per band, the whole painting and the top and bottom
crops are laid together: each crop toned to the whole at large scale (80 dp, so no structure ghosts), feathered 60 dp at
its inner edges. Then the band is graded quieter away from the village and stored as painted: the terrain sits under
the day veil like the old tiles, so the land reads hazier and calmer than the pre-compensated island.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import land as L  # noqa: E402

ROOT = L.ROOT
RENDERS = pathlib.Path.home() / ".cache" / "bati-art-loop" / "iso" / "g8l-11"
PICK = {
    1: {"whole": "a5c1", "top": "a6c0", "bottom": "a6c1", "river": "a7c0"},
    4: {"whole": "a5c0", "top": "a6c1", "bottom": "a5c1", "river": "a7c0"},
    9: {"whole": "a5c1", "top": "a6c0", "bottom": "a5c0", "river": "a7c0"},
}
YARDS = "yards9-yards_a2c0"
FIELDS = "fields4-fields_a1c1"
PIECES_FROM = 10
SCENE12 = ROOT / ".cache" / "scene12.json"  # `engine scene --level 12 --light day --json` on the base


def small_lowpass(x, w, sigma_dp):
    """Normalised convolution at 1/8 resolution: the mean of x where w > 0, spread around, back at full size."""
    f = 8
    xs = x[::f, ::f]
    ws = w[::f, ::f]
    s = sigma_dp * L.K / f
    num = np.stack([nd.gaussian_filter(xs[..., c] * ws, s) for c in range(3)], -1)
    den = nd.gaussian_filter(ws, s)[..., None]
    lo = num / np.maximum(den, 1e-4)
    return np.repeat(np.repeat(lo, f, 0), f, 1)[: x.shape[0], : x.shape[1]]


def band_world(band):
    pick = PICK[band]
    whole, _ = L.place("whole", Image.open(RENDERS / f"band{band}-whole_{pick['whole']}.png"))
    acc = np.zeros_like(whole)
    wsum = np.zeros(whole.shape[:2], np.float32)
    for job in ("top", "bottom"):
        img, w = L.place(job, Image.open(RENDERS / f"band{band}-{job}_{pick[job]}.png"))
        inside = (w > 0).astype(np.float32)
        img = img + (small_lowpass(whole, inside, 80) - small_lowpass(img, inside, 80)) * inside[..., None]
        acc += img * w[..., None]
        wsum += w
    c = np.clip(wsum, 0, 1)[..., None]
    crops = acc / np.maximum(wsum, 1e-6)[..., None]
    world = whole * (1 - c) + crops * c
    world = river(world, band, pick["river"])
    if band >= 4:
        world, n = recede_cottages(world)
        print("cottages receded, roof blobs", n)
    return world


def recede_cottages(world):
    """G8L-11b, as G8L-15's decor recede: the farms stamp's cottages (roofs and walls, not their ground) 18 % less
    saturated and 8 % less contrasted, so the earned buildings outrank them. The mask is found once on the painting:
    the red roofs of the stamp area, grown down over their walls (pixels far from the 20 dp ground mean), feathered."""
    x, y, *_ = L.grid()
    area = (x > -300) & (x < 340) & (y > 330) & (y < 960)
    R, G, B = world[..., 0], world[..., 1], world[..., 2]
    roof = area & (R > G * 1.18) & (R > B * 1.35) & (R > 60)
    lab, n = nd.label(nd.binary_closing(roof, iterations=2 * L.K))
    ground = np.stack([nd.gaussian_filter(world[..., c], 20 * L.K) for c in range(3)], -1)
    odd = np.abs(world - ground).max(-1) > 18
    mask = np.zeros(roof.shape, bool)
    for k, sl in enumerate(nd.find_objects(lab), 1):
        if sl is None or (lab[sl] == k).sum() < 30 * L.K * L.K:
            continue
        ys, xs = sl
        h = ys.stop - ys.start
        box = (slice(ys.start, min(roof.shape[0], ys.stop + int(0.9 * h))), slice(max(0, xs.start - 2 * L.K), xs.stop + 2 * L.K))
        part = (lab[box] == k) | odd[box]
        part = nd.binary_fill_holes(nd.binary_closing(part, iterations=L.K))
        mask[box] |= nd.binary_opening(part, iterations=L.K)
    m = np.clip(nd.gaussian_filter(nd.binary_dilation(mask, iterations=L.K).astype(np.float32), 1.5 * L.K), 0, 1)
    if not mask.any():
        return world, 0
    lum = world.mean(-1, keepdims=True)
    mean = lum[mask].mean()
    graded = lum + (world - lum) * 0.82
    graded = mean + (graded - mean) * 0.92
    return world * (1 - m[..., None]) + graded * m[..., None], int(n)


def river(world, band, pick):
    """G8L-11b: the river job pasted along the river's own corridor (22 dp each side), then its water pre-compensated for
    the day veil, so it reads as the island's stream does, not as a grey band."""
    x, y, *_ = L.grid()
    across = np.abs(L.river_across(x, y))
    img, w = L.place("river", Image.open(RENDERS / f"band{band}-river_{pick}.png"))
    inside = (w > 0).astype(np.float32)
    img = img + (small_lowpass(world, inside, 80) - small_lowpass(img, inside, 80)) * inside[..., None]
    m = (np.clip((22 - across) / 6, 0, 1) * w)[..., None]
    world = world * (1 - m) + img * m
    near_x = np.clip(np.maximum(x - 260, -420 - x) / 300, 0, 1)
    core = (np.clip((4.5 + 3 * near_x + 1 - across) / 2, 0, 1) * 0.85)[..., None]
    lifted = np.clip((world - L.VEIL * L.CREAM) / (1 - L.VEIL), 0, 255)
    return world * (1 - core) + lifted * core


def grade(world):
    """Quieter away from the village (value and saturation fall), into the floor colour at the terrain's edge."""
    x, y, *_ = L.grid()
    centre = np.sqrt(((x + 40) / 640) ** 2 + ((y - 160) / 860) ** 2)
    f = np.clip((centre - 0.7) / 0.8, 0, 1)[..., None]
    grey = world.mean(-1, keepdims=True)
    world = grey + (world - grey) * (1 - 0.3 * f)
    world = world * (0.78 - 0.2 * f)  # darker than the island under the veil, a fifth more at the far edge
    edge_d = np.minimum.reduce([x - L.X0, L.X0 + L.WD - x, y - L.Y0, L.Y0 + L.HD - y])
    e = np.clip(1 - edge_d / 80, 0, 1)[..., None] ** 1.5
    return world * (1 - e) + L.FLOOR * e


def pieces():
    """The level 10 to 12 pieces off the island: name, first level, pose (dp), mirrored."""
    props = {p["id"]: p for p in json.loads((ROOT / "content/village/map/decor.json").read_text())["props"]}
    scene = json.loads(SCENE12.read_text())
    layers = scene.get("scene", scene)["layers"]
    out = []
    for e in layers["objects"]:
        p = props.get(e["id"])
        if e["kind"] == "decor" and p and p["name"].startswith("piece") and (p["from"] or 0) >= PIECES_FROM:
            out.append((p["name"], p["from"], e["pose"], bool(p["mirror"])))
    return out


PAD = 40  # dp around a piece's pose: room for the closing, the growth, the feather and the shadow


def piece_alpha(name, pose, mirror):
    """The sprite's own alpha (0..1) on a window of the world grid around its pose, and the window's top-left (px)."""
    art = json.loads((ROOT / "content/village/map/art.json").read_text())["decor"][name]["day"]
    a = Image.open(ROOT / art).getchannel("A")
    if mirror:
        a = a.transpose(Image.FLIP_LEFT_RIGHT)
    w, h = max(1, round(pose["w"] * L.K)), max(1, round(pose["h"] * L.K))
    m = np.asarray(a.resize((w, h), Image.LANCZOS), np.float32) / 255
    p = PAD * L.K
    out = np.zeros((h + 2 * p, w + 2 * p), np.float32)
    out[p : p + h, p : p + w] = m
    return out, round((pose["y"] - L.Y0) * L.K) - p, round((pose["x"] - L.X0) * L.K) - p


def piece_mask(alpha):
    """The ground a piece stands on: its sprite closed into one footprint, grown 6 dp, feathered."""
    m = nd.binary_closing(alpha > 0.15, iterations=int(14 * L.K))
    m = nd.binary_fill_holes(m)
    m = nd.binary_dilation(m, iterations=int(6 * L.K))
    return np.clip(nd.gaussian_filter(m.astype(np.float32), 3 * L.K), 0, 1)


EARTH = np.array([118, 98, 70], np.float32)
# G8L-11b: the hamlet of levels 11 and 12 (decor.json: four lone houses moved round the core block): a lane from the
# island's north edge past the houses to the farms, and a few trees between them, painted into the ground (no host)
LANE = [(60, -205), (72, -245), (58, -292), (30, -335), (10, -372), (-35, -392), (-95, -392), (-150, -380), (-205, -352), (-245, -318), (-262, -292)]
TREES = [("bouleaux", 165, -300, 34), ("melangee", 30, -452, 38), ("feuillus", -200, -388, 40), ("bouleaux", 140, -385, 30)]


def lane(world, grain):
    """A rutted earth lane, 7 dp wide with darker verges, along LANE."""
    pts = np.array(LANE, float)
    t = np.linspace(0, len(pts) - 1, 600)
    px = np.interp(t, np.arange(len(pts)), pts[:, 0]) + 5 * L.noise((600,), 25, 71)
    py = np.interp(t, np.arange(len(pts)), pts[:, 1])
    m = np.zeros(world.shape[:2], bool)
    m[((py - L.Y0) * L.K).astype(int), ((px - L.X0) * L.K).astype(int)] = True
    d = nd.distance_transform_edt(~m) / L.K
    road = np.clip((4.5 - d) / 2, 0, 1)[..., None]
    verge = np.clip((7 - d) / 2, 0, 1)[..., None] * (1 - road)
    world = world * (1 - 0.12 * verge)
    return world * (1 - 0.5 * road) + np.array([122, 100, 72], np.float32) * grain[..., None] * 0.5 * road


def trees(world):
    """Forest-mass art baked small into the ground between the houses, each with a soft shadow."""
    forest = json.loads((ROOT / "content/village/map/art.json").read_text())["forest"]
    for name, fx, fy, wd in TREES:
        im = Image.open(ROOT / forest[name]["day"]).convert("RGBA")
        w = round(wd * L.K)
        h = round(w * im.height / im.width)
        a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32)
        i, j = round((fy - L.Y0) * L.K) - h, round((fx - L.X0) * L.K) - w // 2
        win = (slice(i, i + h), slice(j, j + w))
        al = a[..., 3:] / 255
        sh = nd.shift(nd.gaussian_filter(al[..., 0], 2 * L.K), (3 * L.K, -4 * L.K), order=1)[..., None]
        world[win] = world[win] * (1 - 0.4 * np.clip(sh, 0, 1))
        world[win] = world[win] * (1 - al) + a[..., :3] * al
    return world


def yards_world(world9):
    """The band 9 world with the ground of the pieces standing at 10, 11 and 12: {level: world}.

    Under each piece, painted over the band's own land (no house in it, so nothing ghosts round the sprite): a
    trodden-earth tint over a third of its closed footprint, the footprint 15 % darker, and a contact shadow, its
    sprite's own alpha blurred 3 dp and cast 4 dp down and 6 dp left. The yards Klein painted (YARDS) were tried
    first and dropped: their painted houses showed as a pale outline round every sprite.
    """
    grain = 1 + 0.08 * L.noise(world9.shape[:2], 3, 61)
    out = {}
    world = world9.copy()
    for level in (10, 11, 12):
        if level == 11:
            world = lane(world, grain)
        if level == 12:
            world = trees(world)
        for name, first, pose, mirror in pieces():
            if first != level:
                continue
            alpha, i, j = piece_alpha(name, pose, mirror)
            h, wd = alpha.shape
            win = (slice(i, i + h), slice(j, j + wd))
            m = piece_mask(alpha)[..., None]
            # the hamlet's core block keeps its meadow (a dark plate under it read as a pasted socle)
            dark, tint = (0.0, 0.15) if name.startswith("piece_bourg") else (0.15, 0.33)
            v = world[win] * (1 - dark * m)
            v = v * (1 - tint * m) + EARTH * grain[win][..., None] * tint * m
            shadow = nd.shift(nd.gaussian_filter(alpha, 3 * L.K), (4 * L.K, -6 * L.K), order=1)
            world[win] = v * (1 - 0.5 * np.clip(shadow, 0, 1))[..., None]
        out[level] = world.copy()
    return out


def tiles_changed(a, b):
    """The tile places whose pixels differ between two worlds."""
    out = []
    for t in L.LAYOUT["terrain"]:
        r = t["rect"]
        i, j = (r["y"] - L.Y0) * L.K, (r["x"] - L.X0) * L.K
        if np.abs(a[i : i + r["h"] * L.K, j : j + r["w"] * L.K] - b[i : i + r["h"] * L.K, j : j + r["w"] * L.K]).max() > 1:
            out.append(tuple(t["tile"]))
    return out


def bands():
    worlds = {}
    for band in (1, 4, 9):
        world = grade(band_world(band))
        worlds[band] = world
        L.cut(world, band)
        Image.fromarray(np.clip(world, 0, 255).astype(np.uint8)).resize((828, 1076), Image.LANCZOS).save(
            L.WORK / f"world-{band}.png")
        print("band", band)
    yw = yards_world(worlds[9])
    prev = worlds[9]
    made = {}
    for level, w in yw.items():
        changed = tiles_changed(prev, w)
        L.cut(w, 9, only=set(changed), suffix=f".t{level}")
        made[level] = changed
        prev = w
    Image.fromarray(np.clip(yw[12], 0, 255).astype(np.uint8)).save(L.WORK / "world-12.png")
    (L.WORK / "yard-tiles.json").write_text(json.dumps({str(k): v for k, v in made.items()}))
    print("yards", made)


def fields():
    """fields.webp repainted: the Klein candidate resampled into the source's own box, its alpha kept, pre-compensated."""
    gp = json.loads((ROOT / "content/village/map/ground-paint.json").read_text())
    box = next(e["box"] for e in gp["day"] if e["source"] == "fields.webp")
    old = Image.open(ROOT / "content/village/paint/ground/fields.webp").convert("RGBA")
    W, H = old.size
    kb, ksize = (-520, 120, 400, 200), (1024, 512)
    k = Image.open(RENDERS / f"{FIELDS}.png").convert("RGB")
    sx, sy = ksize[0] / kb[2], ksize[1] / kb[3]
    left = (box["x"] - kb[0]) * sx
    top = (box["y"] - kb[1]) * sy
    crop = k.crop((round(left), round(top), round(left + box["w"] * sx), round(top + box["h"] * sy))).resize((W, H), Image.LANCZOS)
    rgb = np.asarray(crop, np.float32)
    rgb = np.clip((rgb - L.VEIL * L.CREAM) / (1 - L.VEIL), 0, 255)
    a = np.asarray(old)[..., 3:4]
    Image.fromarray(np.concatenate([rgb.round().astype(np.uint8), a], -1), "RGBA").save(
        ROOT / "content/village/paint/ground/fields.webp", "WEBP", quality=92, method=6, alpha_quality=100)
    print("fields", W, H)


def splice(path, key, value):
    """The file's text at the base with only `key` rewritten, so biome keeps every other line as it was."""
    import subprocess
    rel = path.relative_to(ROOT)
    text = subprocess.run(["/usr/bin/git", "-C", str(ROOT), "show", f"HEAD:{rel}"], capture_output=True,
                          text=True, check=True).stdout
    a = text.index(f'  "{key}": ')
    b = text.index("\n  ]" if text[a + len(key) + 6] == "[" else "\n  }", a) + 4
    if isinstance(value, list):
        body = ",\n".join("    " + json.dumps(e, separators=(", ", ": ")) for e in value)
        block = f'  "{key}": [\n{body}\n  ]'
    else:
        block = "\n".join(json.dumps({key: value}, indent=2).split("\n")[1:-1])
    out = text[:a] + block + text[b:]
    whole = json.loads(out)
    assert whole[key] == value
    return out


def wire():
    """layout.json terrain variants, art.json world keys and the provenance of every new tile (day and night)."""
    yards = {int(k): [tuple(t) for t in v] for k, v in json.loads((L.WORK / "yard-tiles.json").read_text()).items()}
    lp = ROOT / "content/village/map/layout.json"
    layout = json.loads(lp.read_text())
    arts = []
    for t in layout["terrain"]:
        base = t["art"]
        v = [{"fromLevel": 4, "art": f"{base}.t4-8"}, {"fromLevel": 9, "art": f"{base}.t9-12"}]
        v += [{"fromLevel": lvl, "art": f"{base}.t{lvl}"} for lvl in sorted(yards) if tuple(t["tile"]) in yards[lvl]]
        t["variants"] = v
        arts += [base, *(x["art"] for x in v)]
    lp.write_text(splice(lp, "terrain", layout["terrain"]))
    ap = ROOT / "content/village/map/art.json"
    art = json.loads(ap.read_text())
    sol = "assets/images/village/iso/sol"
    art["world"] = {a: {"day": f"{sol}/{a}.webp", "night": f"{sol}/{a}.nuit.webp", "production": True} for a in sorted(arts)}
    ap.write_text(splice(ap, "world", art["world"]))
    pp = ROOT / "scripts/provenance.json"
    prov = json.loads(pp.read_text())
    for k in [k for k in prov if k.startswith(f"{sol}/terrain_") and ".t4-6" in k]:
        del prov[k]
    lic = "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use"
    track = "docs/architecture/engine/g8-look/tracks/g8l-11"
    for a in arts:
        band = "9-12" if ".t9-12" in a or a.split(".")[-1] in ("t10", "t11", "t12") else "4-8" if ".t4-8" in a else "1-3"
        lvl = a.split(".t")[-1] if a.split(".")[-1] in ("t10", "t11", "t12") else None
        how = (f"G8L-11, the land around the village for levels {band}: one tile of the band's painting, {track}/land.py "
               f"(plan, capture in context, inputs) and finish.py (picks in PICK, crops toned to the whole painting at "
               f"80 dp and feathered, graded quieter away from the village), WebP q86")
        if lvl:
            how += (f"; with the ground of the off-island pieces standing at level {lvl[1:]}: earth tint and contact "
                    f"shadow made by {track}/finish.py yards_world, no image call")
        pick = PICK[{"1-3": 1, "4-8": 4, "9-12": 9}[band]]
        prov[f"{sol}/{a}.webp"] = {
            "derived_from": f"~/.cache/bati-art-loop/iso/g8l-11/band{ {'1-3': 1, '4-8': 4, '9-12': 9}[band] }-*.png "
                            f"(whole {pick['whole']}, top {pick['top']}, bottom {pick['bottom']}; sidecars beside them), "
                            f"inputs from {track}/land.py",
            "how": how,
            "model": "FLUX Klein (flux-3-image-klein, Black Forest Labs API)",
            "provider": "Black Forest Labs (direct API)",
            "licence": lic,
        }
        night = f"{sol}/{a}.nuit.webp"
        prov[night] = {**prov.get(night, {}), "derived_from": f"{sol}/{a}.webp",
                       "model": "FLUX Klein (flux-3-image-klein, Black Forest Labs API)",
                       "provider": "Black Forest Labs (direct API)", "licence": lic,
                       "how": "the night: the day file graded by tools/engine/ground-night.ts regradeNightArt, run by npm run content"}
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    for f in (ROOT / sol).glob("terrain_*.t4-6*.webp"):
        f.unlink()
    print("wired", len(arts), "terrain arts")


if __name__ == "__main__":
    step = sys.argv[1] if len(sys.argv) > 1 else "all"
    if step in ("bands", "all"):
        bands()
    if step in ("fields", "all"):
        fields()
    if step in ("wire", "all"):
        wire()
