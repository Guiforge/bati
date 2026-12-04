"""G8L-92 on the world tiles south of the island (assets/images/village/iso/sol, day sources; the bake derives .recul and
.nuit), with no new painting.

    forest  The south forest read milky and softer than the town. Cause: the bake's off-island push-back
            (decor-recede.ts pushBack: CALM.back keeps 78 % of the local contrast and 72 % of the saturation) then the
            day land grade as countryside, whose last step is G8L-60's `haze`, 10 % of a pale grey-green
            (DAY_LOOK.land.haze): on a dark forest that 10 % is a +30 % lift of its darks, a veil. The grade is shared
            with the whole countryside and is not this task's, so the south forest's own sources are counter-graded:
            each pixel moved so that after the haze it lands where the grade without the haze would put it
            (src + a / ((1 - a) x 1.165) x (G - c), G read back from the shipped .recul), and its local contrast at
            the push-back's scale raised by 1 / 0.78. Feathered into the rest of the countryside.
    brook   The brook below the bridge (terrain_21, map dp BROOK) read as a pale trail: its grey-green water desaturated
            and hazed. From 8 (the bridge) its water is a dark blue reflection with the painting's own ripples kept and
            a dark bank; at 4 to 7, with no bridge, the channel is grown over from the grass beside it.

    U=/tmp/g8l80/py/run
    $U world92.py apply      # reads the wave 20 files kept on the first run under ~/.cache/g8l92/work/sol
"""
import pathlib, shutil, sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOL = ROOT / "assets/images/village/iso/sol"
WORK = pathlib.Path.home() / ".cache/g8l92/work/sol"
TILES = {"terrain_20": (-930, 146), "terrain_21": (-340, 146)}  # world50.TILES: the two south-west tiles under the forest
TILE_DP = (591, 999)
HAZE_A, HAZE_C, SLOPE = 0.1, np.array([178.0, 188.0, 186.0]), 1.04 * 1.12  # DAY_LOOK.land haze, value.wild x contrast
FOREST = (430, 480, 200, 250)  # map dp: the counter-grade fades in from y 430 to 480 and out from x 200 to 250
DETAIL = 1 / 0.78  # CALM.back.detail undone at its own scale (decor-recede.ts calm: a box of min(w, h) / 160 px)
BROOK = [(13.5, 426), (17.5, 433), (22.5, 452), (29, 475), (37.5, 489), (40.8, 498.6)]  # map dp
CORRIDOR, BANK = 9, 1.6  # dp: how far from BROOK the channel's paint is looked for, the dark bank's width past it
WATER, BANK_X = np.array([30.0, 38.0, 47.0]), 0.6  # the reflection's colour (its ripples kept round it), the bank x
HIDE = {"terrain_21.t4", "terrain_21.t5", "terrain_21.t4-8", "terrain_21.t7-12"}  # the variants drawn at 4 to 7
HIDE_SHIFT = 7  # dp: the grass that grows over the channel comes from this far west


def snap(name):
    WORK.mkdir(parents=True, exist_ok=True)
    o = WORK / name
    if not o.exists():
        shutil.copyfile(SOL / name, o)
    return o


def brook_masks(rgb, to_px, k):
    """Water and bank (float, 0..1): inside a corridor round BROOK, the channel's own grey-teal paint (blue as high as
    red, green over red; the grass round it is yellow-green, its blue far under its red), closed, and a bank past it."""
    h, w = rgb.shape[:2]
    im = Image.new("L", (w, h), 0)
    ImageDraw.Draw(im).line([to_px(x, y) for x, y in BROOK], fill=255, width=1)
    near = nd.distance_transform_edt(~(np.asarray(im) > 0)) / k < CORRIDOR
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lit = nd.binary_dilation(rgb.mean(-1) > 95, iterations=max(1, round(k)))  # a path's stones and their joints
    wet = near & (b - r > -8) & (g > r) & ~lit
    wet = nd.binary_opening(nd.binary_closing(wet, iterations=1) & ~lit, iterations=1)
    lab, n = nd.label(wet)
    if n:
        sizes = nd.sum(wet, lab, range(1, n + 1))
        wet = np.isin(lab, 1 + np.nonzero(sizes >= max(sizes.max() * 0.15, 4 * k * k))[0])
    water = np.clip(nd.gaussian_filter(wet.astype(float), 0.6), 0, 1)
    d = nd.distance_transform_edt(~wet) / k
    bank = np.clip(BANK + 0.5 - d, 0, 1) * (1 - water) * near
    return water, bank


def brook(rgb, water, bank):
    lo = nd.gaussian_filter(rgb, (2, 2, 0))
    ripple = (rgb - lo).mean(-1, keepdims=True) * 0.9
    w = water[..., None]
    out = rgb * (1 - w) + (WATER + ripple) * w
    return out * (1 - (1 - BANK_X) * bank[..., None])


def hide(rgb, water, bank, k):
    """The channel and its bank grown over: an inpaint from the grass round it (OpenCV Telea), with the grass's grain
    cloned from HIDE_SHIFT dp west where that is not water."""
    import cv2
    m = (np.maximum(water, bank) > 0.05)
    m = nd.binary_dilation(m, iterations=max(1, round(0.8 * k)))
    fill = cv2.inpaint(np.ascontiguousarray(np.clip(rgb, 0, 255).astype(np.uint8)), m.astype(np.uint8), 5,
                       cv2.INPAINT_TELEA).astype(float)
    grain = rgb - nd.gaussian_filter(rgb, (1.5 * k, 1.5 * k, 0))
    sh = int(round(HIDE_SHIFT * k))
    g = np.where(np.roll(m, sh, axis=1)[..., None], np.roll(grain, -sh, axis=1), np.roll(grain, sh, axis=1))
    fill = fill + g
    a = np.clip(nd.gaussian_filter(m.astype(float), 0.7), 0, 1)[..., None]
    return rgb * (1 - a) + fill * a


def tile(name):
    base = name.split(".")[0]
    tx, ty = TILES[base]
    src = Image.open(snap(f"{name}.webp"))
    mode = src.mode
    a = np.asarray(src.convert("RGBA"), float)
    rgb, al = a[..., :3], a[..., 3:]
    h, w = rgb.shape[:2]
    k = w / TILE_DP[0]
    yy, xx = np.mgrid[:h, :w]
    mx, my = tx + (xx + 0.5) / k, ty + (yy + 0.5) / k
    y0, y1, x0, x1 = FOREST
    s = np.clip((my - y0) / (y1 - y0), 0, 1) * np.clip((x1 - mx) / (x1 - x0), 0, 1)
    s = s[..., None]
    recul = np.asarray(Image.open(snap(f"{name}.recul.webp")).convert("RGB"), float)
    g = (recul - HAZE_A * HAZE_C) / (1 - HAZE_A)  # the grade without the haze, read back
    dehaze = rgb + HAZE_A / ((1 - HAZE_A) * SLOPE) * (g - HAZE_C)
    r = max(2, round(min(w, h) / 160))
    box = nd.uniform_filter(dehaze, (2 * r + 1, 2 * r + 1, 1))
    sharp = box + (dehaze - box) * DETAIL
    out = rgb * (1 - s) + sharp * s
    done = ["forest"]
    if base == "terrain_21":
        water, bank = brook_masks(rgb, lambda x, y: ((x - tx) * k, (y - ty) * k), k)
        if name in HIDE:
            out = hide(out, water, bank, k)
            done.append("brook hidden")
        elif any(name.startswith(p) for p in ("terrain_21.v",)):
            out = brook(out, water, bank)
            done.append("brook dark")
    o = np.dstack([np.clip(out, 0, 255), al]).astype(np.uint8)
    img = Image.fromarray(o, "RGBA")
    if mode != "RGBA":
        img = img.convert(mode)
    img.save(SOL / f"{name}.webp", "WEBP", quality=90, method=6)
    return done


def names():
    out = []
    for base in TILES:
        for p in sorted(SOL.glob(f"{base}*.webp")):
            n = p.name[: -len(".webp")]
            if n.endswith((".recul", ".nuit")):
                continue
            out.append(n)
    return out


CART = (312, 434, 18, 15)  # dp: world89's east cart in terrain_22.v8 (8 to 12): centre, half-size of its box
CART_SCALE = 0.72  # it read as a copy of the west cart: smaller, about its wheels' line


def cart():
    """The market's east hooped-cover cart (G8L-89 mirrored it and re-toned its cover) shrunk about its foot: its
    pixels lifted off the earth (a colour key on the box's border), the earth under it filled from the earth round it
    (OpenCV Telea), the cart laid back smaller. A smaller cart, not a second copy."""
    import cv2
    name = "terrain_22.v8"
    im = np.asarray(Image.open(snap(f"{name}.webp")).convert("RGB"), float)
    k = im.shape[1] / TILE_DP[0]
    cx, cy, hw, hh = CART
    ox, oy = 250, 146
    x0, y0 = round((cx - hw - ox) * k), round((cy - hh - oy) * k)
    x1, y1 = round((cx + hw - ox) * k), round((cy + hh - oy) * k)
    p = im[y0:y1, x0:x1]
    border = np.concatenate([p[0], p[-1], p[:, 0], p[:, -1]])
    earth = np.median(border, 0)
    d = np.abs(p - earth).sum(-1)
    h, w = p.shape[:2]
    yy, xx = np.mgrid[:h, :w]
    ell = ((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2 < 0.9  # the stalls' posts at the box's edge
    thing = nd.binary_fill_holes(nd.binary_closing(nd.binary_opening(d > 60, iterations=1), iterations=3)) & ell
    lab, n = nd.label(thing)
    if n > 1:  # the cart: the component nearest the box's centre
        sizes = nd.sum(thing, lab, range(1, n + 1))
        thing = lab == (1 + int(np.argmax(sizes)))
    hole = cv2.dilate(thing.astype(np.uint8), np.ones((5, 5), np.uint8))
    bare = cv2.inpaint(np.ascontiguousarray(p.astype(np.uint8)), hole, 6, cv2.INPAINT_TELEA).astype(float)
    # the inpaint is flat: the earth's grain cloned from the box's own earth half a box away, where that is earth
    grain = p - nd.gaussian_filter(p, (3, 3, 0))
    g = np.zeros_like(p)
    for sh in (w // 2, -(w // 2), h // 2):
        ax = 0 if sh == h // 2 else 1
        gs, ts = np.roll(grain, sh, axis=ax), np.roll(nd.binary_dilation(thing, iterations=5), sh, axis=ax)
        free = (~ts & np.roll(ell, sh, axis=ax) & (np.abs(g).sum(-1) == 0))[..., None]
        g = np.where(free, gs, g)
    bare = bare + g * (hole[..., None] > 0)
    ys, xs = np.nonzero(thing)
    fx, fy = xs.mean(), ys.max()  # its foot: the middle of its lowest row
    M = np.float32([[CART_SCALE, 0, fx * (1 - CART_SCALE)], [0, CART_SCALE, fy * (1 - CART_SCALE)]])
    small = cv2.warpAffine(np.ascontiguousarray(p.astype(np.float32)), M, (w, h), flags=cv2.INTER_AREA)
    a = cv2.warpAffine(thing.astype(np.float32), M, (w, h), flags=cv2.INTER_LINEAR)[..., None]
    out = im.copy()
    out[y0:y1, x0:x1] = bare * (1 - a) + small * a
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(SOL / f"{name}.webp", "WEBP", quality=90, method=6)
    if len(sys.argv) > 2:
        Image.fromarray(np.concatenate([p, out[y0:y1, x0:x1]], 1).astype(np.uint8)).resize(
            (8 * w, 4 * h), Image.LANCZOS).save(sys.argv[2])


def apply():
    for n in names():
        print(n, tile(n), flush=True)
    cart()


if __name__ == "__main__":
    {"apply": apply, "cart": cart}[sys.argv[1]]()
