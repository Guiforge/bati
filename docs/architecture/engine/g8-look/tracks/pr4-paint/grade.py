"""PR4 round 2: the day ground raster's grade, emulated per pixel on low-frequency colour (numpy), and its inverse.
The ground raster calms then grades every paint pixel by its island share (tools/engine/generate-ground-raster.ts:
calmGround with CALM.grass/back, gradeDayLand with islandShareWide), while the countryside tiles were calmed and
graded once as countryside (decor-recede.ts pushBack: CALM.back, share 0). A paint that should read as countryside
inside the island's share must be laid as the inverse of that grade. Detail (calm's blur) is left out: this works on
blurred colour only. Constants copied from tools/engine/day-look.ts (DAY_LOOK.land) and decor-recede.ts (CALM)."""
import json
import subprocess
import numpy as np

TILT = np.array([0.98, 1.06, 0.72])
GRASS = (6, 22)
CONTRAST, MID = 1.12, 92
COOL, WARM = np.array([-2, 0, 3]), np.array([18, 11, -10])
SAT = {"island": 1.27, "wild": 1.05}
VALUE = {"island": 1.15, "wild": 1.04}
HAZE_C, HAZE_A = np.array([178, 188, 186]), 0.1
GAMMA = 0.72
CALM_GRASS = (0.92, 2.0)  # sat, lift
CALM_BACK = (0.72, 0.0)
LUMA = np.array([0.299, 0.587, 0.114])


def calm_tone(x, s):
    sat = CALM_BACK[0] + (CALM_GRASS[0] - CALM_BACK[0]) * s
    lift = CALM_BACK[1] + (CALM_GRASS[1] - CALM_BACK[1]) * s
    y = (x * LUMA).sum(-1, keepdims=True)
    return np.clip(y + (x - y) * sat[..., None] + lift[..., None], 0, 255)


def day_land(d, s):
    """dayLandPixel (tools/engine/day-land.ts), vectorised; `s` the island share per pixel."""
    rg = d[..., 0] - d[..., 1]
    g = 1 - np.clip((rg - GRASS[0]) / (GRASS[1] - GRASS[0]), 0, 1)
    c = d * (1 + g[..., None] * (TILT - 1))
    lum = (c * LUMA).sum(-1)
    sat = SAT["wild"] + (SAT["island"] - SAT["wild"]) * s
    value = VALUE["wild"] + (VALUE["island"] - VALUE["wild"]) * s
    lg = 255 * (np.maximum(0, lum) / 255) ** (1 + (GAMMA - 1) * s)
    lc = (MID + (lg - MID) * CONTRAST) * value
    t = (lum - MID) / np.where(lum < MID, MID, 255 - MID)
    split = np.where((t < 0)[..., None], COOL * g[..., None], WARM)
    haze = HAZE_A * (1 - s)
    v = lc[..., None] + (c - lum[..., None]) * sat[..., None] + split * np.abs(t)[..., None]
    return np.clip(v + (HAZE_C - v) * haze[..., None], 0, 255)


def land(x, s):
    """The ground raster's day grade of colour `x` at island share `s` (calm's tone, then the land grade)."""
    return day_land(calm_tone(x, s), s)


def unland(target, s, x0=None, steps=24):
    """The colour that `land` turns into `target` at share `s` (damped fixed point)."""
    x = np.array(target if x0 is None else x0, dtype=float)
    for _ in range(steps):
        x = np.clip(x + 0.7 * (target - land(x, s)), 0, 255)
    return x


def box(x, rad):
    """Two passes of a (2 rad + 1) box blur over the first two axes, edges clamped."""
    n = 2 * rad + 1
    for _ in range(2):
        for ax in (0, 1):
            pad = [(0, 0)] * x.ndim
            pad[ax] = (rad + 1, rad)
            cs = np.cumsum(np.pad(x, pad, mode="edge"), axis=ax)
            x = (np.take(cs, range(n, cs.shape[ax]), axis=ax) - np.take(cs, range(0, cs.shape[ax] - n), axis=ax)) / n
    return x


def island_share(level, x0, y0, w, h, k, step=4):
    """islandShareWide(level) (tools/engine/cast-shadows.ts) on a raster of w x h px, k px per dp, from map dp (x0, y0):
    read from the engine every `step` dp, bilinear between."""
    js = (f'import {{ islandShareWide }} from "./tools/engine/cast-shadows";'
          f'const f = islandShareWide({level}); const o = [];'
          f'for (let y = {y0}; y <= {y0 + h / k + step}; y += {step}) {{ const r = [];'
          f'for (let x = {x0}; x <= {x0 + w / k + step}; x += {step}) r.push(f(x, y)); o.push(r); }}'
          f'process.stdout.write(JSON.stringify(o));')
    grid = np.array(json.loads(subprocess.check_output(["npx", "tsx", "-e", js], stderr=subprocess.DEVNULL)))
    ys, xs = np.mgrid[0:h, 0:w]
    u, v = (xs + 0.5) / k / step, (ys + 0.5) / k / step
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - i, v - j
    g = lambda a, b: grid[np.clip(b, 0, grid.shape[0] - 1), np.clip(a, 0, grid.shape[1] - 1)]
    return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv
