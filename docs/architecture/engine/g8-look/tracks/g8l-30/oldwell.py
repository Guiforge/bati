"""G8L-30: level 1's old well site. The terrain sprite beyond the island (terrain_21, levels 1 to 3) was painted with
the well and its track at [7, 14] when the well stood there; G8L-03's plot patch hid them, and moving the patch left a
ghost well and a dead track in the wild ground beside the camp. Terrain art is not ground paint, so the cover is a
ground dressing for level 1 (from 2 the island covers the spot), painted in context from the scene render (box.ts) and mapped back to the ground's
colours.

    uv run --no-project --with numpy --with pillow python -I oldwell.py hint     # <cache>/oldwell.hint.png, .mask.png
    uv run --no-project --with numpy --with pillow python -I oldwell.py cut <attempt> <c>   # content/.../oldwell.webp

The scene render carries the day veil and grade; a cut is brought back to the ground raster's colours by a per-channel
linear fit of render to ground over the crop's own on-island pixels outside the mask (residual about 8 levels).
"""
import json, pathlib, subprocess, sys
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path.insert(0, str(HERE))
from camp import BROWN, CACHE, K, noise, seg_dist  # noqa: E402

BOX = (-260, 210, 230, 130)  # map dp, scene and ground rendered over it at 4 px per dp
WELL = ((6.95, 14.2), 1.05)  # the ghost well and its planks: grid centre, radius in cells
TRACK = [(7.7, 13.7), (8.7, 14.2), (9.4, 14.85), (10.0, 15.35), (10.9, 15.75), (11.6, 16.1)]  # the dead track, item 9, traced on the render
HALF = 0.5
GP = ROOT / "content/village/map/ground-paint.json"
DIR = ROOT / "content/village/paint/ground"


def grid():
    h, w = BOX[3] * K, BOX[2] * K
    ys, xs = np.mgrid[0:h, 0:w]
    x, y = BOX[0] + (xs + 0.5) / K, BOX[1] + (ys + 0.5) / K
    u, v = x / 48, 2 * y / 48
    return v + u, v - u


def mask() -> np.ndarray:
    gx, gy = grid()
    n = 0.7 * noise(53, gx / 0.5, gy / 0.5) + 0.3 * noise(54, gx / 0.2, gy / 0.2)
    (cx, cy), r = WELL
    a = np.clip((r + 0.2 * n - np.hypot(gx - cx, gy - cy)) / 0.25, 0, 1)
    for p, q in zip(TRACK, TRACK[1:]):
        dist, _ = seg_dist(gx, gy, p, q)
        a = np.maximum(a, np.clip((HALF + 0.12 * n - dist) / 0.2, 0, 1))
    return (255 * a * a * (3 - 2 * a)).astype(np.uint8)


def hint() -> None:
    r = Image.open(CACHE / "oldwell.render.png").convert("RGB")
    m = Image.fromarray(mask())
    m.save(CACHE / "oldwell.mask.png")
    Image.composite(Image.blend(r, Image.new("RGB", r.size, BROWN), 0.95), r, m).save(CACHE / "oldwell.hint.png")


def cut(attempt: int, c: int) -> None:
    r = np.array(Image.open(CACHE / "oldwell.render.png").convert("RGB"), dtype=np.float64)
    g = np.array(Image.open(CACHE / "oldwell.ground.png").convert("RGBA"), dtype=np.float64)
    m = mask()
    fit = (g[..., 3] == 255) & (m == 0)
    cand = np.array(Image.open(CACHE / f"oldwell_a{attempt}_c{c}.png").convert("RGB").resize((r.shape[1], r.shape[0]), Image.LANCZOS), dtype=np.float64)
    out = np.zeros(g.shape, np.uint8)
    for ch in range(3):
        a, b = np.linalg.lstsq(np.vstack([r[fit][:, ch], np.ones(fit.sum())]).T, g[fit][:, ch], rcond=None)[0]
        out[..., ch] = np.clip(a * cand[..., ch] + b, 0, 255)
    out[..., 3] = m
    Image.fromarray(out).save(DIR / "oldwell.webp", "WEBP", quality=90, method=6, exact=True)
    spec = json.loads(GP.read_text())
    spec["day"] = [e for e in spec["day"] if e["source"] != "oldwell.webp"]
    at = max(i for i, e in enumerate(spec["day"]) if e["kind"] == "dressing" and e["from"] <= 1) + 1
    spec["day"].insert(at, {"kind": "dressing", "source": "oldwell.webp",
                            "box": {"x": BOX[0], "y": BOX[1], "w": BOX[2], "h": BOX[3]}, "from": 1, "until": 1})
    GP.write_text(json.dumps(spec, indent=2) + "\n")
    side = CACHE / f"oldwell_a{attempt}_c{c}.json"
    seed = json.loads(side.read_text()).get("seed", "?") if side.exists() else "?"
    pp = DIR / "provenance.json"
    prov = json.loads(pp.read_text())
    prov["oldwell.webp"] = {
        "model": f"FLUX Klein (flux-3-image-klein, Black Forest Labs API), G8L-30 attempt {attempt}, candidate {c}, seed {seed}, prompt in docs/architecture/engine/g8-look/tracks/g8l-30/paint_ground.py",
        "derived_from": "the level 1 day scene over the box (tracks/g8l-30/box.ts.txt), the mask by tracks/g8l-30/oldwell.py",
        "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
        "how": "G8L-30: wild meadow over the ghost well and dead track the terrain sprite keeps at the well's old plot [7, 14], level 1; cut under the feathered mask, mapped from the scene's colours to the ground's by a per-channel linear fit, WebP q90 (alpha lossless)",
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(GP), str(pp)], capture_output=True)
    print("cut oldwell", attempt, c)


if __name__ == "__main__":
    if sys.argv[1] == "hint":
        hint()
    else:
        cut(int(sys.argv[2]), int(sys.argv[3]))
