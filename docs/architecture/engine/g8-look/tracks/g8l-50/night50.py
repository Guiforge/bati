"""G8L-50: each level's painted night as one fixed colour function of its day land, so land that does not change by day
does not change by night, and the stream of the day is the stream of the night (the Klein nights of G8L-47 lost it at
1, 3 and 6, and left pale patches and black corners). The function is fitted once on G8L-47's own nights where they
were good (levels 6 to 12, day land -> night layer): a second-degree polynomial in RGB, then each channel's spread
matched, for the land; a second one for the water, fitted on the stream course of levels 9 to 12, with a faint
moonlit lift on the water's highlights. Laid as before (ground-paint.json `night`, kinds dressing and stream), now
over the whole island (the day land's alpha) rather than feathered by wildness.

    $U night50.py fit      # WORK/night-fit.json
    $U night50.py cut      # content/village/paint/ground/night-lNN.webp, from the land-lNN.webp on disk
"""
import json, pathlib, sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50"
GROUND = ROOT / "content/village/paint/ground"
W, H = 2312, 1496
FIT = HERE / "night-fit.json"
KNEE = 105


def feats(rgb):
    r, g, b = (rgb[..., i] / 255 for i in range(3))
    return np.stack([np.ones_like(r), r, g, b, r * r, g * g, b * b, r * g, g * b, r * b], -1)


def stream(n):
    m = np.asarray(Image.open(WORK / f"flat/f{n}.stream.png").convert("L").resize((W, H), Image.BOX)) > 127
    return m


def rgba(p):
    return np.asarray(Image.open(p).convert("RGBA"), float)


def fit():
    out = {}
    for name, levels, sel in (("land", range(6, 13), lambda n: ~nd.binary_dilation(stream(n), iterations=10)),
                              ("water", range(9, 13), lambda n: nd.binary_erosion(stream(n), iterations=3))):
        X, Y = [], []
        for n in levels:
            d, nt = rgba(WORK / f"orig/land-l{n:02d}.webp"), rgba(WORK / f"orig/night-l{n:02d}.webp")
            m = (d[..., 3] > 250) & (nt[..., 3] > 250) & sel(n)
            idx = np.flatnonzero(m.ravel())[:: 7 if name == "land" else 1]
            X.append(d[..., :3].reshape(-1, 3)[idx])
            Y.append(nt[..., :3].reshape(-1, 3)[idx])
        X, Y = np.concatenate(X), np.concatenate(Y)
        F = feats(X)
        coef = np.linalg.lstsq(F, Y, rcond=None)[0]
        P = F @ coef
        # the regression shrinks the spread where the painting differs: give it back per channel
        gain = (Y.std(0) / P.std(0)).tolist()
        out[name] = {"coef": coef.tolist(), "mean": P.mean(0).tolist(), "gain": gain, "n": int(len(X))}
        print(name, len(X), "gain", np.round(gain, 3), "target mean", Y.mean(0).round(1))
    FIT.write_text(json.dumps(out) + "\n")


def apply(rgb, f):
    P = feats(rgb) @ np.array(f["coef"])
    m = np.array(f["mean"])
    return m + (P - m) * np.array(f["gain"])


def cut():
    f = json.loads(FIT.read_text())
    for n in range(1, 13):
        d = rgba(GROUND / f"land-l{n:02d}.webp")
        land, water = apply(d[..., :3], f["land"]), apply(d[..., :3], f["water"])
        lum = d[..., :3] @ [0.299, 0.587, 0.114]
        # moonlight on the water: its brightest strokes (foam, ripples) lifted a little and cooled
        glint = np.clip((lum - np.percentile(lum[stream(n) & (d[..., 3] > 250)], 85)) / 40, 0, 1)[..., None]
        water = water * 0.72 + glint * np.array([18, 24, 34.0])
        s = nd.gaussian_filter(nd.binary_erosion(stream(n), iterations=1).astype(float), 2)[..., None]
        rgb = land * (1 - s) + water * s
        # the moonlit paths stay the lightest ground but quieter than the lit windows: a soft knee above KNEE
        y = rgb @ [0.299, 0.587, 0.114]
        y2 = np.where(y > KNEE, KNEE + (y - KNEE) * 0.55, y)
        rgb = rgb * (y2 / np.maximum(y, 1e-3))[..., None]
        al = d[..., 3:4]
        o = np.dstack([np.where(al > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(GROUND / f"night-l{n:02d}.webp", "WEBP", quality=88, method=6, exact=True)
        print("night", n)
    pp = GROUND / "provenance.json"
    p = json.loads(pp.read_text())
    for n in range(1, 13):
        p[f"night-l{n:02d}.webp"] = {
            "model": "none: a colour function of land-l%02d.webp (G8L-50, night50.py), fitted on G8L-47's FLUX Klein nights of levels 6 to 12" % n,
            "derived_from": f"land-l{n:02d}.webp (this folder)",
            "licence": "derived from land-l%02d.webp, OpenAI terms (the API customer owns the output), and the BFL Klein nights it was fitted on" % n,
            "how": ("G8L-50: night = a second-degree RGB polynomial of the day land, spread matched per channel, fitted on "
                    "G8L-47's nights of 6 to 12; the stream through a second fit on 9 to 12 with its highlights cooled and "
                    "lifted; a soft knee on the light paths above 105 (x0.55); the day land's alpha, 2 px per dp, WebP q88; drawn after the night grade as before"),
        }
    pp.write_text(json.dumps(dict(sorted(p.items())), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    {"fit": fit, "cut": cut}[sys.argv[1]]()
