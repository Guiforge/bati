"""G8L-97: a calm lawn under the town from level 7 to 12 (content/village/paint/ground/land-lNN.webp, 2 px per dp over
AREA). Big buildings sat on a busy painted meadow (tufts, flowers, stones, damp patches); the lawn between the streets
is now a mown meadow with broad soft light and shade only.

One canvas for every level (so the levels agree): the original level 12 lawn low-passed by normalised convolution
(LP_DP, only lawn pixels count, so a street never bleeds into it), plus the faint mown texture of one OpenAI
gpt-image-2.6-sunburst repaint of level 12's land (the ground-probe candidate `island_a1`, prompt CALM below: only its
high-pass above TEX_DP is used), mean matched per channel to the old lawn. Each level lays it over its own original
through soft masks:
    kept as original pixels: the level's streets (the engine's road network, `engine roads --level N --json`, drawn as
    bands between cell centres), the paved square, the stream (G8L-50 flat masks), the tilled plots, the edge woods,
    the off-network painted path in the south-east, and a band EDGE_DP along the island's edge
    feather: FEATHER_DP (half a cell) on the lawn mask, KEEP_DP on the kept mask
    yards: the calm is pulled back to YARD_KEEP of its weight within YARD_DP of each building's skirt patch (the
    scene's `traits.patch`), so the yards melt into the ground they always had
    ramp: RAMP per level, so 6 -> 7 is no jump

    U=<python with numpy, scipy, pillow>
    $U land97.py apply      # land-l07 .. land-l12 from their originals (kept in WORK/orig on first read), in place
    $U land97.py prov

Inputs outside the repo: WORK (~/.cache/bati-art-loop/iso/g8l-97): roadsN.json and sceneN.json (the CLI's dumps),
island_a1.fit.png (the registered repaint); FLAT: G8L-50's stream masks.
"""
import json
import pathlib
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
GROUND = ROOT / "content/village/paint/ground"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-97"
FLAT = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-50/flat"
AREA, K = (-638, -230, 1156, 748), 2
LEVELS = range(7, 13)
RAMP = {7: 0.55, 8: 0.8, 9: 1.0, 10: 1.0, 11: 1.0, 12: 1.0}
LP_DP, LP_GAIN, TEX_DP, TEX_GAIN = 28, 0.5, 6, 0.9
GRAIN_GAIN = 0.25  # the old lawn's own grain and soft patches (below LP_DP) at this gain: calm, not plastic
FEATHER_DP, KEEP_DP, EDGE_DP = 12, 3, (6, 18)
YARD_DP, YARD_KEEP = 12, 0.55
# land px boxes (x0, y0, x1, y1) kept whole: tilled rows west, the north fields, the market strip, the two edge woods
BOXES = [(380, 800, 900, 1060), (1120, 40, 1540, 220), (1660, 450, 1900, 670), (80, 540, 580, 840), (1920, 800, 2230, 1000)]
PATH_BOX = (1150, 1000, 1900, 1460)  # the painted path from the square's south-east arm to the island's edge
CALM = ("Image 1 is the ground of a small walled town seen from above at an angle (isometric), without its buildings: "
        "a grassy plateau with a blue stream crossing it diagonally, beige paved streets in right-angled zigzags, a "
        "round paved square with a compass star near the bottom, a few tilled plots and fields, and a rough grassy edge "
        "with hedges and small woods around the plateau. Large buildings will stand on this ground, so repaint ONLY the "
        "grass between the streets as a calm, even, flat surface: short mown lawn in one soft mid green, with only very "
        "faint, broad, low-contrast variation and a few patches of packed bare earth of almost the same value near the "
        "streets. Remove the tall grass tufts, the flowers, the stones, the dark damp patches, the scattered bright "
        "spots and every small painted path that is not one of the paved streets. No objects, no strong shadows, no "
        "texture strokes. Keep exactly in place and unchanged: the stream and its banks, every paved street, the round "
        "square and its star, the tilled plots and fields, the plateau's outline and its hedged edge, the small woods "
        "on the left and right edges. Same camera, scale, framing and soft light from the upper left; the same muted, "
        "dark, low-saturation palette; hand-painted gouache in the manner of a Franco-Belgian comic background.")


def orig(n):
    """The land as HEAD fdb9056bd left it (kept on the first read)."""
    o = WORK / f"orig/land-l{n:02d}.webp"
    if not o.exists():
        o.parent.mkdir(parents=True, exist_ok=True)
        o.write_bytes(subprocess.run(["git", "-C", str(ROOT), "show", f"fdb9056bd:content/village/paint/ground/land-l{n:02d}.webp"],
                                     capture_output=True, check=True).stdout)
    return np.asarray(Image.open(o).convert("RGBA"), float)


def px(x, y):
    return (x - AREA[0]) * K, (y - AREA[1]) * K


def cell_px(c):
    return px((c[0] - c[1]) * 24, (c[0] + c[1] + 1) * 12)


def masks(n, L):
    H, W = L.shape[:2]
    rgb, inside = L[..., :3], L[..., 3] > 250
    im = Image.new("L", (W, H))
    d = ImageDraw.Draw(im)
    for e in json.loads((WORK / f"roads{n}.json").read_text())["edges"]:
        a, b = cell_px(e["from"]), cell_px(e["to"])
        d.line([a, b], fill=255, width=34)
        for p in (a, b):
            d.ellipse([p[0] - 17, p[1] - 17, p[0] + 17, p[1] + 17], fill=255)
    for b in BOXES:
        d.rectangle(b, fill=255)
    roads = np.asarray(im) > 0
    stream = np.asarray(Image.open(FLAT / f"f{n}.stream.png").convert("L")) > 127
    sm = nd.gaussian_filter(rgb, (5, 5, 0))
    square = nd.binary_opening(sm.max(-1) > 95, iterations=4)
    lab, k = nd.label(square)
    square = np.isin(lab, 1 + np.flatnonzero(nd.sum(square, lab, range(1, k + 1)) > 3000))
    med = np.median(rgb[inside & ~roads & ~stream], 0)
    plots = nd.binary_opening((nd.gaussian_filter(rgb, (8, 8, 0)).max(-1) < med.max() * 0.6) & inside, iterations=6)
    lab, k = nd.label(plots)
    plots = np.isin(lab, 1 + np.flatnonzero(nd.sum(plots, lab, range(1, k + 1)) > 6000))
    # the painted path: path-coloured pixels (red at least green's, lighter than the lawn) inside PATH_BOX
    x0, y0, x1, y1 = PATH_BOX
    path = np.zeros_like(inside)
    s = sm[y0:y1, x0:x1]
    path[y0:y1, x0:x1] = (s[..., 0] >= s[..., 1] * 0.97) & (s.max(-1) > med.max() * 1.25)
    path = nd.binary_opening(path, iterations=2)
    lab, k = nd.label(path)
    path = np.isin(lab, 1 + np.flatnonzero(nd.sum(path, lab, range(1, k + 1)) > 800))
    path = nd.binary_dilation(path, iterations=10)
    keep = nd.binary_dilation(roads | square | plots | path, iterations=6) | nd.binary_dilation(stream, iterations=12)
    yard = Image.new("L", (W, H))
    d = ImageDraw.Draw(yard)
    for e in json.loads((WORK / f"scene{n}.json").read_text())["layers"]["ground"]:
        if e["kind"] == "skirt" and e.get("traits", {}).get("patch"):
            d.polygon([px(x, y) for x, y in e["traits"]["patch"]], fill=255)
    yard = np.asarray(yard) > 0
    edge = nd.distance_transform_edt(inside) / K
    return inside, keep, yard, edge


def canvas():
    """The calm lawn, from level 12's lawn and the repaint's texture."""
    L = orig(12)
    inside, keep, _, edge = masks(12, L)
    lawn = (inside & ~keep & (edge > 18)).astype(float)
    O = L[..., :3]
    s = LP_DP * K
    lp = nd.gaussian_filter(O * lawn[..., None], (s, s, 0)) / np.maximum(nd.gaussian_filter(lawn, s), 1e-3)[..., None]
    T = np.asarray(Image.open(WORK / "island_a1.fit.png").convert("RGB"), float)
    tex = T - nd.gaussian_filter(T, (TEX_DP * K, TEX_DP * K, 0))
    m = lawn > 0
    band = (O - lp) * nd.gaussian_filter(lawn, 2)[..., None]  # the old lawn's detail below LP_DP: grain and mid patches, tufts and puddles at GRAIN_GAIN only
    c = O[m].mean(0) + LP_GAIN * (lp - O[m].mean(0)) + TEX_GAIN * tex + GRAIN_GAIN * band
    return c - c[m].mean(0) + O[m].mean(0)


def apply():
    C = canvas()
    for n in LEVELS:
        L = orig(n)
        inside, keep, yard, edge = masks(n, L)
        w = nd.gaussian_filter((inside & ~keep).astype(float), FEATHER_DP * K)
        w *= 1 - nd.gaussian_filter(keep.astype(float), KEEP_DP * K)
        w *= np.clip((edge - EDGE_DP[0]) / (EDGE_DP[1] - EDGE_DP[0]), 0, 1)
        near = nd.gaussian_filter(nd.binary_dilation(yard, iterations=YARD_DP * K // 2).astype(float), YARD_DP * K / 2)
        w *= 1 - (1 - YARD_KEEP) * np.clip(near, 0, 1)
        w *= RAMP[n] * inside
        rgb = L[..., :3] * (1 - w[..., None]) + C * w[..., None]
        al = L[..., 3]
        o = np.dstack([np.where(al[..., None] > 0, np.clip(rgb, 0, 255), 0), al]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(GROUND / f"land-l{n:02d}.webp", "WEBP", quality=90, method=6, exact=True)
        Image.fromarray((w * 255).astype(np.uint8)).save(WORK / f"w{n}.png")
        Image.fromarray((keep * 255).astype(np.uint8)).save(WORK / f"keep{n}.png")
        print(n, "calm weight mean on the island", round(float(w[inside].mean()), 3))


HOW = ("G8L-97 (docs/architecture/engine/g8-look/tracks/g8l-97/land97.py): the lawn between the streets calmed for the "
       "big buildings of the late levels: one canvas for levels 7 to 12 (level 12's lawn low-passed over {lp} dp by "
       "normalised convolution at {lg} of its swing, plus {gg} of its own detail below that, plus the high-pass above {tex} dp of one OpenAI gpt-image-2.6-sunburst repaint of level "
       "12's land, prompt CALM there, mean matched per channel to the old lawn), laid through soft masks (feather {f} dp) "
       "that keep the streets, square, stream, plots, edge woods, the south-east painted path and a {e0}-{e1} dp edge "
       "band as they were, pulled back to {yk} near each building's yard, at {ramp} of its weight on this level; WebP q90 "
       "(alpha lossless)")


def prov():
    p = GROUND / "provenance.json"
    d = json.loads(p.read_text())
    for n in LEVELS:
        e = d[f"land-l{n:02d}.webp"]
        e["how"] = e["how"].split(" G8L-97 (")[0]  # this track's sentence is the last one: rewritten, never doubled
        e["how"] += " " + HOW.format(lp=LP_DP, lg=LP_GAIN, gg=GRAIN_GAIN, tex=TEX_DP, f=FEATHER_DP, e0=EDGE_DP[0], e1=EDGE_DP[1], yk=YARD_KEEP,
                                     ramp=RAMP[n])
        if "G8L-97" not in e["model"]:
            e["model"] += " + OpenAI gpt-image-2.6-sunburst (G8L-97)"
    p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    subprocess.run(["npx", "biome", "format", "--write", str(p)], cwd=ROOT, check=True)  # the ledger is Biome-formatted


if __name__ == "__main__":
    {"apply": apply, "prov": prov}[sys.argv[1]]()
