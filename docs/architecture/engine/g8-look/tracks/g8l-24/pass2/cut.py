"""G8L-24 pass 2: key the chosen Klein renders and ship them under assets/images/village/iso/rituel/.

    python3 -I cut.py day      # the day picks, and their night inputs (the cut on green) for paint.py night_<x>
    python3 -I cut.py night    # the night picks

Green renders: alpha from how far green rises over red and blue, the green spill pulled back, cropped to the alpha,
the feet (the lowest opaque row's centre) written beside the webp as `<name>.json` {size, feet}. The light: alpha from
its brightness on black, colour unpremultiplied, so it is drawn over the scene like any image.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso")]
import isolib as L  # noqa: E402

CACHE = L.WORK / "g8l-24"
OUT = ROOT / "assets/images/village/iso/rituel"
DAY = {"scaffold_s": "scaffold_s_a1_c1", "scaffold_m": "scaffold_m_a1_c0", "scaffold_l": "scaffold_l_a1_c1",
       "dust": "dust_a1_c2", "burst": "burst_a1_c1"}
NIGHT = {"scaffold_s": "night_scaffold_s_a1_c1", "scaffold_m": "night_scaffold_m_a1_c2",
         "scaffold_l": "night_scaffold_l_a1_c0", "dust": "night_dust_a1_c2"}


def key(rgb: np.ndarray) -> np.ndarray:
    """Alpha from the green excess against the backdrop's own (read in the corners), the colour unmixed from it."""
    f = rgb.astype(float)
    h, w = f.shape[:2]
    bg = np.median(np.concatenate([f[:8, :8], f[:8, -8:], f[-8:, :8], f[-8:, -8:]]).reshape(-1, 3), axis=0)
    over = f[..., 1] - np.maximum(f[..., 0], f[..., 2])
    full = bg[1] - max(bg[0], bg[2])
    a = np.clip(1 - (over - 6) / (full * 0.8), 0, 1)
    col = (f - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3)
    # what spill is left: green never above the warmer of red and blue (thin dust took the backdrop's tint)
    col[..., 1] = np.minimum(col[..., 1], 0.94 * np.maximum(col[..., 0], col[..., 2]))
    col = np.clip(col, 0, 255)
    a[a < 0.04] = 0
    return np.dstack([col, a * 255]).round().astype(np.uint8)


def light(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(float)
    a = np.clip((f.max(axis=2) - 18) / 200, 0, 1)
    col = np.clip(f / np.maximum(a[..., None], 1e-3), 0, 255)
    return np.dstack([col, a * 255]).round().astype(np.uint8)


def save(im: Image.Image, name: str, size: int) -> None:
    box = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(box)
    im.thumbnail((size, size), Image.LANCZOS)
    a = np.asarray(im.getchannel("A")) > 128
    rows = np.where(a.any(axis=1))[0]
    bottom = int(rows[-1]) if len(rows) else im.height - 1
    xs = np.where(a[bottom])[0]
    feet = [int(xs.mean()) if len(xs) else im.width // 2, bottom]
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / f"{name}.webp", quality=88, method=6)
    (OUT / f"{name}.json").write_text(json.dumps({"size": [im.width, im.height], "feet": feet}) + "\n")


def ship(picks: dict, side: str) -> None:
    for job, stem in picks.items():
        rgb = np.asarray(Image.open(CACHE / f"{stem}.png").convert("RGB"))
        if job == "burst":
            save(Image.fromarray(light(rgb)), f"burst", 384)
            continue
        keyed = key(rgb)
        if job == "dust" and side == "night":
            # Klein's night dust came out cyan: graded to a dark grey-brown earth, lit by nothing
            f = keyed[..., :3].astype(float)
            grey = f @ np.array([0.3, 0.55, 0.15])
            keyed[..., :3] = np.clip(grey[..., None] * np.array([0.78, 0.74, 0.72]), 0, 255).round().astype(np.uint8)
        elif side == "night":
            # the night canvas came out a bright teal: half-way to its own grey, so it sits under the moon like the rest
            f = keyed[..., :3].astype(float)
            grey = (f @ np.array([0.3, 0.55, 0.15]))[..., None]
            keyed[..., :3] = np.clip(0.5 * f + 0.5 * grey * 0.9, 0, 255).round().astype(np.uint8)
        cut = Image.fromarray(keyed)
        if job == "dust":
            h, w = rgb.shape[:2]
            for i in range(4):
                x, y = (i % 2) * w // 2, (i // 2) * h // 2
                save(cut.crop((x, y, x + w // 2, y + h // 2)), f"dust_{i}.{side}", 192)
        else:
            save(cut, f"{job}.{side}", 512)
            if side == "day":  # the night's input: the cut alone on clean green
                (CACHE / "night_in").mkdir(exist_ok=True)
                bg = Image.new("RGB", cut.size, (0, 255, 0))
                bg.paste(cut, (0, 0), cut)
                bg.save(CACHE / "night_in" / f"{job}.png")
        if job == "dust" and side == "day":
            (CACHE / "night_in").mkdir(exist_ok=True)
            Image.open(CACHE / f"{stem}.png").convert("RGB").save(CACHE / "night_in" / "dust.png")


if __name__ == "__main__":
    ship(DAY if sys.argv[1] == "day" else NIGHT, sys.argv[1])
    print(sorted(p.name for p in OUT.iterdir()))
