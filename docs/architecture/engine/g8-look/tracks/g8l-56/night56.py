"""G8L-56: G8L-50's night land (tracks/g8l-50/night50.py, same fit, night-fit.json), moved toward the night target
(rounds/g8l-56/targets/night-*): the hue tilted from grey-violet to moonlit blue-green (x TILT per channel, the same as
tools/engine/ground-night.ts NIGHT_LAND.tilt and NIGHT_GRADE.tilt, so yards and countryside agree), the light paths
kneed harder (KNEE, KEEP: a road far from a fire glowed by itself; the firelight brings the day's road back near a
fire), and the stream a thread of moonlight: its water lifted less (x0.8), its brightest strokes cooled and lifted
more, so it reads at every level.

    U="uv run -q --no-project --with numpy --with pillow --with scipy python"
    $U night56.py cut      # content/village/paint/ground/night-lNN.webp, from the land-lNN.webp on disk
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "g8l-50"))
import night50 as N  # noqa: E402

TILT = np.array([0.85, 1.1, 1.08])
KNEE, KEEP = 78, 0.4
GLINT = np.array([40, 55, 80.0])
SHEEN = np.array([22, 34, 52.0])  # the moon on the whole water, so the stream is lighter than the land
LOOK = (1.2, 64, 1.35)  # contrast, mid, saturation: tools/engine/ground-night.ts NIGHT_LOOK


def look(rgb):
    c, mid, sat = LOOK
    y = (rgb @ [0.299, 0.587, 0.114])[..., None]
    return mid + (y - mid) * c + (rgb - y) * sat


def cut():
    f = json.loads(N.FIT.read_text())
    for n in range(1, 13):
        d = N.rgba(N.GROUND / f"land-l{n:02d}.webp")
        land, water = N.apply(d[..., :3], f["land"]), N.apply(d[..., :3], f["water"])
        lum = d[..., :3] @ [0.299, 0.587, 0.114]
        st = N.stream(n)
        glint = np.clip((lum - np.percentile(lum[st & (d[..., 3] > 250)], 70)) / 30, 0, 1)[..., None]
        water = water * 0.8 + SHEEN + glint * GLINT
        s = nd.gaussian_filter(nd.binary_erosion(st, iterations=1).astype(float), 2)[..., None]
        rgb = (land * (1 - s) + water * s) * TILT
        y = rgb @ [0.299, 0.587, 0.114]
        knee = np.where(y > KNEE, KNEE + (y - KNEE) * KEEP, y)
        # the water's moon glint is light on purpose: the knee spares it
        y2 = knee * (1 - s[..., 0]) + y * s[..., 0]
        rgb = look(rgb * (y2 / np.maximum(y, 1e-3))[..., None])
        al = d[..., 3:4]
        o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(N.GROUND / f"night-l{n:02d}.webp", "WEBP", quality=88, method=6, exact=True)
        print("night", n)
    pp = N.GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    for n in range(1, 13):
        e = p[f"night-l{n:02d}.webp"]
        e["model"] = e["model"].replace("(G8L-50, night50.py)", "(G8L-50 night50.py, G8L-56 night56.py)")
        e["how"] = ("G8L-50: night = a second-degree RGB polynomial of the day land, spread matched per channel, fitted on "
                    "G8L-47's nights of 6 to 12; the stream through a second fit on 9 to 12. G8L-56 (night56.py): water x0.8 "
                    "plus a cool sheen, its brightest strokes cooled and lifted (a moon thread), the whole tilted x[0.85, 1.1, 1.08] toward "
                    "moonlit blue-green, a knee on the light paths above 78 (x0.4, the water spared), then value x1.2 round 64 and saturation x1.35 (the night target's look); the day land's alpha, "
                    "2 px per dp, WebP q88; drawn after the night grade as before")
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    {"cut": cut}[sys.argv[1]]()
