"""G8L-43 round 2: the world tile below the island at levels 4 to 8 and 9 to 12 as a quiet painted foreground (the
dead band: two houses, a pen and khaki fields past the ground raster's end, the composition judge's first complaint).
Painted in context by Klein from the scene render (the band below the island tinted flat, the island kept), then
mapped to the tile's source colours by a per-channel fit over the band's own tile pixels (render = recede + veil of the
source), made a little darker and quieter than the island, and blended into the day source of terrain_21 and
terrain_22 (the variant the level uses) under a feathered mask; `npm run content` re-derives .recul and .nuit.

    # inputs (box.ts, ground.ts copied in from their .ts.txt), from the repo root:
    npx tsx <here>/box.ts <level> day <x> <y> <w> <h> 2 <cache>/w<level>.render.png
    npx tsx <here>/ground.ts <level> day <x> <y> <w> <h> <cache>/w<level>.ground.png
    uv run --no-project --with numpy --with pillow --with scipy python -I world.py hint <level>
    python3 -I world.py paint <level> <attempt>
    uv run ... python -I world.py cut <level> <attempt> <c>
"""
import concurrent.futures, json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-43"
K = 2
JOBS = {6: ((-240, 380, 580, 380), "t4-8"), 12: ((-290, 400, 640, 400), "t9-12")}
TILES = {"terrain_21": (-340, 146), "terrain_22": (250, 146)}
TILE_DP = (591, 999)
SOL = ROOT / "assets/images/village/iso/sol"
TINT = (96, 92, 66)
QUIET = {"contrast": 0.82, "value": 0.9}
FEATHER = 48  # dp, round 3 (24 in round 2, and none at the top)
PROMPT = (
    "Image 1 is a piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: the grassy edge "
    "of a village at the top and a flat muted olive area below it. Paint the flat olive area as calm countryside "
    "below the village, quieter and a little darker than the village: rolling meadows of tall grass in muted olive and "
    "ochre, a few low hedgerows and small groves of round trees with soft shadows to the right, the edges of two or "
    "three muted fields with soft furrows, a narrow footpath winding down. Low contrast, no bright colours. No "
    "building, no house, no roof, no fence, no pen, no water, no people. Keep the village edge at the top exactly as "
    "it is, the same camera and framing.")


def masks(level: int):
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    (x, y, w, h), _ = JOBS[level]
    g = Image.open(CACHE / f"w{level}.ground.png").convert("RGBA").resize((w * K, h * K), Image.NEAREST)
    a = np.asarray(g, float)[..., 3]
    island = a > 250
    away = nd.distance_transform_edt(~island) / K
    m = np.clip((away - 6) / 10, 0, 1)
    ys, xs = np.mgrid[0 : h * K, 0 : w * K] / K
    # round 3: feathered on all four sides, wider. Round 2 left the top edge hard, and wherever the island did not reach
    # it (both sides of the island) the box's top showed as a horizontal seam (y 380 at 4 to 8, y 400 at 9 to 12)
    e = np.clip(np.minimum.reduce([xs, w - xs, ys, h - ys]) / FEATHER, 0, 1)
    return m * e * e * (3 - 2 * e), a


def hint(level: int) -> None:
    import numpy as np
    from PIL import Image
    r = Image.open(CACHE / f"w{level}.render.png").convert("RGB")
    m, _ = masks(level)
    mk = Image.fromarray((255 * np.clip(m * 2, 0, 1)).astype(np.uint8))
    Image.composite(Image.new("RGB", r.size, TINT), r, mk).save(CACHE / f"w{level}.hint.png")


def paint(level: int, attempt: int) -> None:
    from PIL import Image
    sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
    import iso_loop as I
    import flux
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    h = Image.open(CACHE / f"w{level}.hint.png")
    f = (0.97 * 1024 * 1024 / (h.width * h.height)) ** 0.5
    size = (int(h.width * f / 16) * 16, int(h.height * f / 16) * 16)
    i1 = CACHE / f"in_w{level}_a{attempt}.png"
    outs = [CACHE / f"w{level}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    h.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    assert each == 0.009, (size, each)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-43 w{level} a{attempt}", "g8l_43")
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-43/w{level}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"level": level, "size": size, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}))


def cut(level: int, attempt: int, c: int) -> None:
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    (bx, by, bw, bh), variant = JOBS[level]
    m, ga = masks(level)
    r = np.asarray(Image.open(CACHE / f"w{level}.render.png").convert("RGB"), float)
    cand = np.asarray(Image.open(CACHE / f"w{level}_a{attempt}_c{c}.png").convert("RGB")
                      .resize((bw * K, bh * K), Image.LANCZOS), float)
    tiles = {n: np.asarray(Image.open(SOL / f"{n}.{variant}.webp").convert("RGB"), float) for n in TILES}
    # the source under every box pixel, nearest
    ys, xs = np.mgrid[0 : bh * K, 0 : bw * K]
    mx, my = bx + (xs + 0.5) / K, by + (ys + 0.5) / K
    src = np.zeros_like(r)
    for n, (tx, ty) in TILES.items():
        t = tiles[n]
        sel = (mx >= tx) & (mx < tx + TILE_DP[0])
        u = np.clip(((mx - tx) / TILE_DP[0] * t.shape[1]).astype(int), 0, t.shape[1] - 1)
        v = np.clip(((my - ty) / TILE_DP[1] * t.shape[0]).astype(int), 0, t.shape[0] - 1)
        src[sel] = t[v[sel], u[sel]]
    fit = (ga == 0) & (m > 0.5)
    out = np.empty_like(cand)
    for ch in range(3):
        a, b = np.linalg.lstsq(np.vstack([r[fit][:, ch], np.ones(fit.sum())]).T, src[fit][:, ch], rcond=None)[0]
        out[..., ch] = a * cand[..., ch] + b
    mean = nd.gaussian_filter(out, (20 * K, 20 * K, 0))
    out = (mean + (out - mean) * QUIET["contrast"]) * QUIET["value"]
    for n, (tx, ty) in TILES.items():
        t = tiles[n].copy()
        th, tw = t.shape[:2]
        kx, ky = tw / TILE_DP[0], th / TILE_DP[1]
        x0, x1 = max(0, int((bx - tx) * kx)), min(tw, int((bx + bw - tx) * kx))
        y0, y1 = max(0, int((by - ty) * ky)), min(th, int((by + bh - ty) * ky))
        if x0 >= x1 or y0 >= y1:
            continue
        py, px = np.mgrid[y0:y1, x0:x1]
        dx, dy = tx + (px + 0.5) / kx, ty + (py + 0.5) / ky
        i = np.clip(((dy - by) * K).astype(int), 0, bh * K - 1)
        j = np.clip(((dx - bx) * K).astype(int), 0, bw * K - 1)
        w = m[i, j][..., None]
        t[y0:y1, x0:x1] = t[y0:y1, x0:x1] * (1 - w) + out[i, j] * w
        Image.fromarray(np.clip(t, 0, 255).astype(np.uint8)).save(SOL / f"{n}.{variant}.webp", "WEBP", quality=86, method=6)
        print("wrote", f"{n}.{variant}.webp")
    led = ROOT / "scripts/provenance.json"
    prov = json.loads(led.read_text())
    for n in TILES:
        key = f"assets/images/village/iso/sol/{n}.{variant}.webp"
        prov[key]["how"] = prov[key]["how"].split("; G8L-43 round 2 (docs/architecture/engine/g8-look/tracks/g8l-43/world.py)")[0]
        prov[key]["how"] += (f"; G8L-43 round 2 (docs/architecture/engine/g8-look/tracks/g8l-43/world.py): the band below "
                             f"the island at level {level} repainted in context by Klein (attempt {attempt}, candidate {c}, "
                             "prompt PROMPT there) as a quiet foreground, fitted to the tile's colours, darker and lower in "
                             "contrast, blended under a mask feathered 48 dp on all four sides (round 3), WebP q86")
    led.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    cmd, level = sys.argv[1], int(sys.argv[2])
    {"hint": lambda: hint(level), "paint": lambda: paint(level, int(sys.argv[3])),
     "cut": lambda: cut(level, int(sys.argv[3]), int(sys.argv[4]))}[cmd]()
