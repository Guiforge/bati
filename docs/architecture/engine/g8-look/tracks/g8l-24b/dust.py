"""G8L-24b: the ritual's dust, retouched from pass 3's three Klein dust sheets (no new paid call).

    python3 -I dust.py

Pass 3 shipped one sheet (`dust_a1_c1`) as three moments of one puff, so every puff was the same cauliflower. Its two
other candidates (`c0`, rounder; `c2`, a tall plume) are painted shapes too: each sheet is cut into its three moments
(thrown, billowing, thinning), giving three shapes `v`. Retouch, per moment:
- day: half-way to grey, a dusty earth less saturated than the ochre Klein painted; green held under red;
- the rim feathered and its colour taken from inside, so no dark keyed edge reads as an outline;
- night: graded from the retouched day (darker, cooler, never black), so it still takes light;
- lit: the same dust lit warm from inside and below (the reveal's light through it), for day and night.
Writes assets/images/village/iso/rituel/dust_<v>_<k>.<day|night|lit-day|lit-night>.webp (192 x 174 canvases, foot at
the bottom centre, so the moments cross-fade in place).
"""
import pathlib
import numpy as np
from PIL import Image, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SRC = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-24/p3"
OUT = ROOT / "assets/images/village/iso/rituel"
SHEETS = ["dust_a1_c1", "dust_a1_c0", "dust_a1_c2"]
W, H = 192, 174
WARM = np.array([240.0, 168.0, 72.0])  # rawColors.isoLueur


def key(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(float)
    bg = np.median(np.concatenate([f[:8, :8], f[:8, -8:], f[-8:, :8], f[-8:, -8:]]).reshape(-1, 3), axis=0)
    over = f[..., 1] - np.maximum(f[..., 0], f[..., 2])
    full = bg[1] - max(bg[0], bg[2])
    a = np.clip(1 - (over - 6) / (full * 0.8), 0, 1)
    col = (f - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3)
    col[..., 1] = np.minimum(col[..., 1], 0.86 * col[..., 0])
    a[a < 0.05] = 0
    return np.dstack([np.clip(col, 0, 255), a * 255])


def blur(x: np.ndarray, r: float) -> np.ndarray:
    m = max(float(x.max()), 1e-6)
    im = Image.fromarray(np.clip(x / m * 255, 0, 255).round().astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(float) * m / 255


def moments(rgba: np.ndarray) -> list:
    col = rgba[..., 3].sum(axis=0)
    w = rgba.shape[1]
    cuts = [int(np.argmin(col[int(w * a):int(w * b)])) + int(w * a) for a, b in ((0.2, 0.45), (0.5, 0.75))]
    edges = [0, *cuts, w]
    return [rgba[:, edges[i]:edges[i + 1]] for i in range(3)]


def bbox(rgba: np.ndarray) -> tuple:
    ys, xs = np.where(rgba[..., 3] > 30)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def retouch(rgba: np.ndarray) -> np.ndarray:
    col, a = rgba[..., :3], rgba[..., 3] / 255
    # the rim: alpha feathered, its colour from the dust just inside it
    soft = blur(a, 4)
    a2 = np.minimum(a, np.clip(soft * 1.25 - 0.08, 0, 1))
    inner = np.dstack([blur(col[..., c] * a, 5) for c in range(3)]) / np.maximum(blur(a, 5), 1e-3)[..., None]
    rim = np.clip((a - blur(np.minimum(a, np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(
        ImageFilter.MinFilter(7))) / 255), 1.5)) * 3, 0, 1)[..., None]
    col = col * (1 - rim) + np.clip(inner, 0, 255) * rim
    # dusty earth: half-way to grey, lifted a little
    grey = (col @ np.array([0.3, 0.55, 0.15]))[..., None]
    col = 0.58 * col + 0.42 * grey * np.array([1.04, 0.99, 0.93])
    return np.dstack([np.clip(col, 0, 255), a2 * 255])


def night(rgba: np.ndarray) -> np.ndarray:
    col = rgba[..., :3]
    grey = (col @ np.array([0.3, 0.55, 0.15]))[..., None]
    out = (0.45 * col + 0.55 * grey) * np.array([0.5, 0.5, 0.56])
    return np.dstack([np.clip(out, 0, 255), rgba[..., 3]])


def lit(rgba: np.ndarray, strength: float) -> np.ndarray:
    """Lit from inside and below: screen toward the warm light, strongest low in the middle of the cloud."""
    h, w = rgba.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    a = rgba[..., 3] / 255
    dense = blur(a, 8)  # deeper inside the cloud, more light
    g = np.clip(1 - np.hypot((xx - w / 2) / (w * 0.55), (yy - h * 0.8) / (h * 0.75)), 0, 1)
    k = np.clip(strength * (0.35 + 0.65 * g) * dense, 0, 1)[..., None]
    col = rgba[..., :3]
    screen = 255 - (255 - col) * (255 - WARM) / 255
    return np.dstack([np.clip(col * (1 - k) + screen * k, 0, 255), rgba[..., 3]])


def place(m: np.ndarray) -> np.ndarray:
    x0, y0, x1, y1 = bbox(m)
    part = m[y0:y1, x0:x1]
    k = min((W - 24) / part.shape[1], (H - 10) / part.shape[0])
    im = Image.fromarray(part.round().astype(np.uint8)).resize(
        (max(1, round(part.shape[1] * k)), max(1, round(part.shape[0] * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    canvas.paste(im, ((W - im.width) // 2, H - im.height - 2))
    return np.asarray(canvas).astype(float)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for v, stem in enumerate(SHEETS):
        cut = key(np.asarray(Image.open(SRC / f"{stem}.png").convert("RGB")))
        ms = moments(cut)
        # one scale for a sheet's three moments, so they cross-fade without jumping in size
        boxes = [bbox(m) for m in ms]
        hmax = max(b[3] - b[1] for b in boxes)
        wmax = max(b[2] - b[0] for b in boxes)
        k = min((W - 24) / wmax, (H - 10) / hmax)
        for i, (m, b) in enumerate(zip(ms, boxes)):
            part = m[b[1]:b[3], b[0]:b[2]]
            im = Image.fromarray(part.round().astype(np.uint8)).resize(
                (max(1, round(part.shape[1] * k)), max(1, round(part.shape[0] * k))), Image.LANCZOS)
            canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            canvas.paste(im, ((W - im.width) // 2, H - im.height - 2))
            day = retouch(np.asarray(canvas).astype(float))
            nig = night(day)
            for name, px in (("day", day), ("night", nig), ("lit-day", lit(day, 0.35)), ("lit-night", lit(nig, 0.4))):
                Image.fromarray(px.round().astype(np.uint8)).save(OUT / f"dust_{v}_{i}.{name}.webp", quality=88, method=6)
    print(sorted(p.name for p in OUT.glob("dust_*_*.*.webp")))


if __name__ == "__main__":
    main()
