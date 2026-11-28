"""G8L-24 pass 3: key the chosen Klein renders and ship them under assets/images/village/iso/rituel/.

    python3 -I cut.py

- scaffold_<c>.<light>.webp and scaffold_<c>_poles.<light>.webp: the wrapped scaffold and its bare frame, cut on the
  same box so one fades in over the other; feet written in `<name>.json`. Night: the painted night, the bare frame
  graded from the day one; at night the outer pixel ring is darkened, so no edge reads as light.
- dust_<k>.<light>.webp: three moments of one puff (thrown, billowing, thinning), each on the same canvas with its foot
  at the bottom centre, so they cross-fade in place. Night graded to dark grey-brown.
- burst.webp: pass 2's light, its white core taken out (the centre's alpha and highlights pulled down).
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso")]
import isolib as L  # noqa: E402

P2 = L.WORK / "g8l-24"
P3 = P2 / "p3"
OUT = ROOT / "assets/images/village/iso/rituel"
FULL = {"s": "scaffold_s_a1_c0", "m": "scaffold_m_a1_c2", "l": "scaffold_l_a1_c1"}
POLES = {"s": "poles_scaffold_s_a1_c0", "m": "poles_scaffold_m_a1_c0", "l": "poles_scaffold_l_a1_c0"}
NIGHT = {"s": "night_scaffold_s_a1_c1", "m": "night_scaffold_m_a1_c0", "l": "night_scaffold_l_a1_c0"}
DUST = {"day": "dust_a1_c1", "night": "night_dust_a1_c0"}


def key(rgb: np.ndarray) -> np.ndarray:
    """Alpha from the green excess against the backdrop's own (read in the corners), the colour unmixed from it."""
    f = rgb.astype(float)
    bg = np.median(np.concatenate([f[:8, :8], f[:8, -8:], f[-8:, :8], f[-8:, -8:]]).reshape(-1, 3), axis=0)
    over = f[..., 1] - np.maximum(f[..., 0], f[..., 2])
    full = bg[1] - max(bg[0], bg[2])
    a = np.clip(1 - (over - 6) / (full * 0.8), 0, 1)
    col = (f - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3)
    # the green spill left: green never above the warmer of red and blue
    col[..., 1] = np.minimum(col[..., 1], 0.94 * np.maximum(col[..., 0], col[..., 2]))
    col = np.clip(col, 0, 255)
    a[a < 0.04] = 0
    return np.dstack([col, a * 255])


def grade_night(rgba: np.ndarray, k: float = 1.0) -> np.ndarray:
    """Darker, a little cooler, half-way to grey."""
    f = rgba[..., :3]
    grey = (f @ np.array([0.3, 0.55, 0.15]))[..., None]
    out = (0.35 * f + 0.65 * grey) * np.array([0.46, 0.46, 0.52]) * k
    return np.dstack([np.clip(out, 0, 255), rgba[..., 3]])


def dark_rim(rgba: np.ndarray) -> np.ndarray:
    """Night: the outer ring of the silhouette darkened, so a keyed edge never reads as a light line."""
    a = Image.fromarray(rgba[..., 3].astype(np.uint8))
    inner = np.asarray(a.filter(ImageFilter.MinFilter(5))).astype(float) / 255
    rim = np.clip(rgba[..., 3] / 255 - inner, 0, 1)[..., None]
    out = rgba.copy()
    out[..., :3] = out[..., :3] * (1 - 0.7 * rim)
    return out


def load(stem: str, base: pathlib.Path = P3) -> np.ndarray:
    return key(np.asarray(Image.open(base / f"{stem}.png").convert("RGB")))


def save(rgba: np.ndarray, box: tuple, name: str, size: int, feet_from: np.ndarray | None = None) -> None:
    im = Image.fromarray(rgba.round().astype(np.uint8)).crop(box)
    k = size / max(im.size)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    ref = Image.fromarray((feet_from if feet_from is not None else rgba)[..., 3].astype(np.uint8)).crop(box)
    a = np.asarray(ref.resize(im.size)) > 128
    rows = np.where(a.any(axis=1))[0]
    bottom = int(rows[-1]) if len(rows) else im.height - 1
    xs = np.where(a[bottom])[0]
    feet = [int(xs.mean()) if len(xs) else im.width // 2, bottom]
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / f"{name}.webp", quality=88, method=6)
    (OUT / f"{name}.json").write_text(json.dumps({"size": list(im.size), "feet": feet}) + "\n")


def bbox(*layers: np.ndarray) -> tuple:
    a = np.max([l[..., 3] for l in layers], axis=0) > 60
    ys, xs = np.where(a)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def scaffolds() -> None:
    for c in FULL:
        full, poles, night = load(FULL[c]), load(POLES[c]), load(NIGHT[c])
        box = bbox(full)  # the frame is cut on the wrapped one's box: they share their feet
        save(full, box, f"scaffold_{c}.day", 512)
        save(poles, box, f"scaffold_{c}_poles.day", 512, feet_from=full)
        save(dark_rim(grade_night(night, 2.3)), box, f"scaffold_{c}.night", 512, feet_from=full)
        save(dark_rim(grade_night(poles, 1.4)), box, f"scaffold_{c}_poles.night", 512, feet_from=full)


def dust() -> None:
    for light, stem in DUST.items():
        cut = load(stem)
        if light == "day":
            # Klein's thin dust took an olive cast: green held under red, as earth is
            cut[..., 1] = np.minimum(cut[..., 1], 0.86 * cut[..., 0])
        else:
            # dark grey-brown earth, lit by nothing
            grey = cut[..., :3] @ np.array([0.3, 0.55, 0.15])
            cut[..., :3] = np.clip(grey[..., None] * np.array([0.62, 0.57, 0.52]), 0, 255)
        # split at the two emptiest columns between the moments, never across a cloud
        col = cut[..., 3].sum(axis=0)
        w = cut.shape[1]
        cuts = [int(np.argmin(col[int(w * a):int(w * b)])) + int(w * a) for a, b in ((0.2, 0.45), (0.5, 0.75))]
        edges = [0, *cuts, w]
        thirds = [cut[:, edges[i]:edges[i + 1]] for i in range(3)]
        boxes = [bbox(t) for t in thirds]
        cw = max(b[2] - b[0] for b in boxes)
        ch = max(b[3] - b[1] for b in boxes)
        for k, (t, b) in enumerate(zip(thirds, boxes)):
            cx = (b[0] + b[2]) // 2
            canvas = np.zeros((ch + 16, cw + 32, 4))
            part = t[b[1]:b[3], b[0]:b[2]]
            x0 = 16 + cw // 2 - (cx - b[0])
            x0 = max(0, min(cw + 32 - part.shape[1], x0))
            canvas[ch + 16 - part.shape[0]:, x0:x0 + part.shape[1]] = part
            # a soft rim: whatever reached the canvas edge fades out before it
            H, W = canvas.shape[:2]
            yy, xx = np.mgrid[0:H, 0:W]
            rim = np.clip(np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]) / 14, 0, 1)
            canvas[..., 3] *= rim
            save(canvas, (0, 0, W, H), f"dust_{k}.{light}", 192)


def burst() -> None:
    f = np.asarray(Image.open(P2 / "burst_a1_c1.png").convert("RGB")).astype(float)
    a = np.clip((f.max(axis=2) - 18) / 200, 0, 1)
    col = np.clip(f / np.maximum(a[..., None], 1e-3), 0, 255)
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(xx - w / 2, yy - h / 2) / (w / 2)
    a = np.minimum(a, 0.8)  # never opaque: the painting under it stays seen
    col = np.minimum(col, np.array([255, 205, 130]))  # highlights stay warm gold, never white
    rgba = np.dstack([col, a * 255])
    save(rgba, bbox(rgba), "burst", 384)


if __name__ == "__main__":
    scaffolds()
    dust()
    burst()
    print(sorted(p.name for p in OUT.iterdir() if p.suffix == ".webp"))
