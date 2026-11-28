"""G8L-24b: key the chosen night scaffolds (paint.py) and ship them as scaffold_<c>.night.webp; the bare
frame's night (scaffold_<c>_poles.night.webp) regraded the same way.

    python3 -I cut.py

Klein lit a lantern and hung ropes but kept a dusk palette: the cut darkens it away from the lantern (its glow kept
as painted), keeps the umber warm, never blue, and darkens the outer ring so no keyed edge reads as light. Cut on its
the day render's box, 512 high, feet written beside it, as pass 3's cut.py does.
"""
import json, pathlib
import numpy as np
from PIL import Image, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SRC = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-24b"
OUT = ROOT / "assets/images/village/iso/rituel"
PICK = {"s": "night_s_a1_c1", "m": "night_m_a1_c0", "l": "night_l_a1_c0"}
DAY = {"s": "scaffold_s_a1_c0", "m": "scaffold_m_a1_c2", "l": "scaffold_l_a1_c1"}
P3 = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-24/p3"


def key(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(float)
    bg = np.median(np.concatenate([f[:8, :8], f[:8, -8:], f[-8:, :8], f[-8:, -8:]]).reshape(-1, 3), axis=0)
    over = f[..., 1] - np.maximum(f[..., 0], f[..., 2])
    full = bg[1] - max(bg[0], bg[2])
    a = np.clip(1 - (over - 6) / (full * 0.8), 0, 1)
    col = (f - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3)
    col[..., 1] = np.minimum(col[..., 1], 0.94 * np.maximum(col[..., 0], col[..., 2]))
    a[a < 0.04] = 0
    return np.dstack([np.clip(col, 0, 255), a * 255])


def blur(x: np.ndarray, r: float) -> np.ndarray:
    m = max(float(x.max()), 1e-6)
    im = Image.fromarray(np.clip(x / m * 255, 0, 255).round().astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(float) * m / 255


def night(rgba: np.ndarray, k: float = 1.0) -> np.ndarray:
    col = rgba[..., :3]
    flame = ((col[..., 0] > 200) & (col[..., 0] - col[..., 2] > 90)).astype(float)
    glow = np.clip(blur(flame, 26) * 9, 0, 1)[..., None]
    grey = (col @ np.array([0.3, 0.55, 0.15]))[..., None]
    dark = (0.6 * col + 0.4 * grey) * np.array([0.5, 0.47, 0.46]) * k
    out = dark * (1 - glow) + col * glow
    # outer ring darkened: a keyed edge never reads as a light line
    a = rgba[..., 3]
    inner = np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.MinFilter(5))).astype(float) / 255
    rim = np.clip(a / 255 - inner, 0, 1)[..., None]
    out = out * (1 - 0.7 * rim * (1 - glow))
    return np.dstack([np.clip(out, 0, 255), a])


def save(rgba: np.ndarray, name: str, by: np.ndarray) -> None:
    """Cut on `by`'s box (the day render Klein edited), so the night shares the day's size and feet."""
    ys, xs = np.where(by[..., 3] > 60)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    im = Image.fromarray(rgba.round().astype(np.uint8)).crop(box)
    k = 512 / im.height
    im = im.resize((round(im.width * k), 512), Image.LANCZOS)
    a = np.asarray(im)[..., 3] > 128
    rows = np.where(a.any(axis=1))[0]
    bottom = int(rows[-1])
    feet = [int(np.where(a[bottom])[0].mean()), bottom]
    im.save(OUT / f"{name}.webp", quality=88, method=6)
    (OUT / f"{name}.json").write_text(json.dumps({"size": list(im.size), "feet": feet}) + "\n")


if __name__ == "__main__":
    for c, stem in PICK.items():
        day = key(np.asarray(Image.open(P3 / f"{DAY[c]}.png").convert("RGB")))
        save(night(key(np.asarray(Image.open(SRC / f"{stem}.png").convert("RGB")))), f"scaffold_{c}.night", day)
        # the bare frame by night: pass 3's painted frame, graded the same warm way (no lantern on it yet)
        poles = key(np.asarray(Image.open(P3 / f"poles_scaffold_{c}_a1_c0.png").convert("RGB")))
        save(night(poles, 0.7), f"scaffold_{c}_poles.night", day)
    for c in PICK:
        print(c, (OUT / f"scaffold_{c}.night.json").read_text().strip(), (OUT / f"scaffold_{c}.day.json").read_text().strip())
