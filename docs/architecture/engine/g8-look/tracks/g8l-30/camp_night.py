"""G8L-30: level 1's warm pool round the fire at night (paint list, "A light pool at night"). No paid call. NOT
APPLIED: engine-ground-raster pins `night` empty (G8L-06), and the brief keeps night to the existing grade; kept as
the recipe for when a night layer is allowed.

    uv run --no-project --with numpy --with pillow python -I camp_night.py

The ground-paint pipeline lays a level's `night` layers over the graded night ground (generate-ground-raster.ts). This
one is the day ground of level 1 under the camp's box (ground.ts, with the camp and stakes in), warmed toward the fire's
amber and laid with an alpha that falls from the fire outward over about three cells, grained by the paint's own
value noise: the ground the fire lights is the painted day ground seen in warm light, so the pool is painted pixels,
not a vector disc. Level 1 only: from level 2 the forge's and fountain's plots under it differ from level 1's.
"""
import json, pathlib, subprocess, sys
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path.insert(0, str(HERE))
from camp import BOX, CACHE, K, noise  # noqa: E402

GP = ROOT / "content/village/map/ground-paint.json"
DIR = ROOT / "content/village/paint/ground"
WARM = np.array([1.0, 0.8, 0.56])  # the fire's amber, as a multiply on the day colour
GAIN, PEAK, REACH, CORE = 0.92, 0.72, 3.8, 0.5  # brightness, centre alpha, cells to nothing, cells at full
HEART = (12.2, 11.1)  # the pool's centre: the fire, pulled toward the seats on its north side


def main() -> None:
    day = np.array(Image.open(CACHE / "camp.after.ground.png").convert("RGBA"), dtype=np.float32)
    h, w = day.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    x, y = BOX[0] + (xs + 0.5) / K, BOX[1] + (ys + 0.5) / K
    u, v = x / 48, 2 * y / 48
    gx, gy = v + u, v - u
    d = np.hypot(gx - HEART[0], gy - HEART[1])
    t = np.clip((REACH - d) / (REACH - CORE), 0, 1)
    fall = t * t * (3 - 2 * t)
    grain = 0.82 + 0.18 * noise(41, gx / 0.4, gy / 0.4)
    a = PEAK * fall**1.4 * grain * (day[..., 3] / 255)
    rgb = np.clip(day[..., :3] * WARM * GAIN, 0, 255)
    out = np.dstack([rgb, 255 * a]).astype(np.uint8)
    Image.fromarray(out).save(DIR / "camp-night.webp", "WEBP", quality=90, method=6, exact=True)
    spec = json.loads(GP.read_text())
    spec["night"] = [e for e in spec["night"] if e["source"] != "camp-night.webp"] + [
        {"kind": "dressing", "source": "camp-night.webp",
         "box": {"x": BOX[0], "y": BOX[1], "w": BOX[2], "h": BOX[3]}, "from": 1, "until": 1}]
    GP.write_text(json.dumps(spec, indent=2) + "\n")
    pp = DIR / "provenance.json"
    prov = json.loads(pp.read_text())
    prov["camp-night.webp"] = {
        "model": "none: derived from painted pixels by docs/architecture/engine/g8-look/tracks/g8l-30/camp_night.py",
        "derived_from": "the live day ground of level 1 over the camp's box (tracks/g8l-30/ground.ts.txt), camp.webp and the stakes included",
        "how": "G8L-30: level 1's warm pool round the fire at night, the day ground warmed to the fire's amber under a falloff of about three cells, grained; laid over the graded night ground",
    }
    pp.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")
    subprocess.run([str(ROOT / "node_modules/.bin/biome"), "format", "--write", str(GP), str(pp)], capture_output=True)
    print("camp-night", out.shape, "max alpha", int(out[..., 3].max()))


if __name__ == "__main__":
    main()
