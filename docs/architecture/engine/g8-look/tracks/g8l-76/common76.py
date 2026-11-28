"""G8L-76 shared paths and helpers (land at 2 px per dp over AREA, world at K px per dp over world50.BOX)."""
import json, pathlib, shutil, sys, time

import numpy as np
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "g8l-50"), str(HERE.parent / "g8l-55"), str(HERE.parent / "g8l-62"),
                str(HERE.parent / "g8l-66")]
ROOT = HERE.parents[5]
WORK = pathlib.Path("/tmp/g8l-76/work")
GROUND = ROOT / "content/village/paint/ground"
SOL = ROOT / "assets/images/village/iso/sol"
FLAT = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50/flat"
AREA, K = (-638, -230, 1156, 748), 2
W, H = AREA[2] * K, AREA[3] * K
SESSION, CAP = "g8l-76", 2.6
LEDGER = HERE / "ledger.jsonl"


def px(x, y):
    """dp -> land px."""
    return (x - AREA[0]) * K, (y - AREA[1]) * K


def proj(gx, gy):
    return (gx - gy) * 24, (gx + gy) * 12


def flat(n, k):
    return np.asarray(Image.open(FLAT / f"f{n}.{k}.png").convert("L")) > 127


def band(n, kinds=("earth", "stones", "paving")):
    return np.logical_or.reduce([flat(n, k) for k in kinds])


def orig(n):
    """The land as wave 16 left it (kept on the first read)."""
    (WORK / "orig").mkdir(parents=True, exist_ok=True)
    o = WORK / f"orig/land-l{n:02d}.webp"
    if not o.exists():
        shutil.copyfile(GROUND / f"land-l{n:02d}.webp", o)
    return np.asarray(Image.open(o).convert("RGBA"), float)


def load(n):
    return np.asarray(Image.open(GROUND / f"land-l{n:02d}.webp").convert("RGBA"), float)


def save(n, rgb, al):
    o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
    Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)


def spent():
    return sum(json.loads(l)["dollars"] for l in LEDGER.read_text().splitlines()) if LEDGER.exists() else 0.0


def call(out, prompt, src, size, extra=()):
    out = pathlib.Path(out)
    if out.exists():
        sys.exit("a candidate is never re-rolled in place")
    if spent() + 0.3 > CAP:
        sys.exit(f"cap: {spent():.3f} $")
    sys.path.insert(0, str(HERE.parent / "g8l-46"))
    import oai as O
    O.SESSION, O.LEDGER, O.PROV, O.CAP = SESSION, LEDGER, WORK / "provenance-calls.json", 50
    t = time.time()
    O.call(out, prompt, [src, *extra], f"{size[0]}x{size[1]}", "high", "low")
    print(json.dumps({"out": out.name, "seconds": round(time.time() - t), "spent": round(spent(), 4)}))


def grid_view(img, box_dp, origin_dp, k, out, step=50, scale=1.0):
    """img (HxWx3) whose pixel (0,0) is origin_dp at k px per dp; crop box_dp (x, y, w, h), dp ticks every step."""
    x, y, w, h = box_dp
    x0, y0 = int((x - origin_dp[0]) * k), int((y - origin_dp[1]) * k)
    c = Image.fromarray(np.clip(img[y0 : y0 + int(h * k), x0 : x0 + int(w * k)], 0, 255).astype(np.uint8))
    c = c.resize((int(c.size[0] * scale), int(c.size[1] * scale)))
    d = ImageDraw.Draw(c)
    s = k * scale
    for gx in range((x // step + 1) * step, x + w, step):
        d.line([((gx - x) * s, 0), ((gx - x) * s, c.size[1])], fill=(255, 0, 255), width=1)
        d.text(((gx - x) * s + 2, 2), str(gx), fill=(255, 255, 255))
    for gy in range((y // step + 1) * step, y + h, step):
        d.line([(0, (gy - y) * s), (c.size[0], (gy - y) * s)], fill=(255, 0, 255), width=1)
        d.text((2, (gy - y) * s + 2), str(gy), fill=(255, 255, 255))
    c.convert("RGB").save(out, quality=85)


def variant_at(tile, n):
    """The art a world tile shows at level n (layout.json variants, PARKED skipped as world.ts does)."""
    lay = json.loads((ROOT / "content/village/map/layout.json").read_text())
    parked = {"terrain_10.t10", "terrain_10.t11", "terrain_11.t10", "terrain_11.t11", "terrain_11.t12", "terrain_21.t12"}
    for t in lay["terrain"]:
        if t["art"] == tile:
            best = (0, t["art"])
            for v in t.get("variants", []):
                if best[0] < v["fromLevel"] <= n and v["art"] not in parked:
                    best = (v["fromLevel"], v["art"])
            return best[1]


def composite(n, k=1):
    """Level n's world tiles (rows 1 and 2) with its land on top, over world50.BOX at k px per dp."""
    import world50 as W50
    Wd, Hd = W50.BOX[2], W50.BOX[3]
    out = np.zeros((Hd * k, Wd * k, 3))
    for t, (tx, ty) in W50.TILES.items():
        img = Image.open(SOL / f"{variant_at(t, n)}.webp").convert("RGB").resize(
            (W50.TILE_DP[0] * k, W50.TILE_DP[1] * k), Image.LANCZOS)
        x0, y0 = (tx - W50.BOX[0]) * k, (ty - W50.BOX[1]) * k
        w, h = min(img.size[0], out.shape[1] - x0), min(img.size[1], out.shape[0] - y0)
        out[y0 : y0 + h, x0 : x0 + w] = np.asarray(img, float)[:h, :w]
    L = np.asarray(Image.open(GROUND / f"land-l{n:02d}.webp").convert("RGBA").resize((AREA[2] * k, AREA[3] * k),
                                                                                      Image.LANCZOS), float)
    x0, y0 = (AREA[0] - W50.BOX[0]) * k, (AREA[1] - W50.BOX[1]) * k
    a = L[..., 3:4] / 255
    sl = out[y0 : y0 + AREA[3] * k, x0 : x0 + AREA[2] * k]
    out[y0 : y0 + AREA[3] * k, x0 : x0 + AREA[2] * k] = sl * (1 - a) + L[..., :3] * a
    return out, (W50.BOX[0], W50.BOX[1])
