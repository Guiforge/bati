"""G8L-43: no flat pale diamond on the island (defect 2). G8L-03's plot patches (plots-lNN.webp, a calm lighter meadow
under each building's plot) read as vector diamonds wherever a building does not cover them. Each is repainted from
the interior meadow under it (interior.webp, the same brushwork, so no tone seam) worn to trodden earth in noisy
blotches that thicken toward the middle; the alpha keeps its tufted edge. Where the building stands its yard covers
it; where the plot is still empty it reads as worn ground marked by use, not as a shape laid on the grass.

    uv run --no-project --with numpy --with pillow --with scipy python -I plots.py <dir of the original plots> <out dir>
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).resolve().parents[6]
GP = json.loads((ROOT / "content/village/map/ground-paint.json").read_text())
INTERIOR = next(e for e in GP["day"] if e["kind"] == "interior")
WEAR = np.array([1.12, 0.94, 0.74])  # a multiply: green meadow to trodden earth, its brushwork kept


def sample(img: np.ndarray, box: dict, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    h, w = img.shape[:2]
    u = np.clip(((x - box["x"]) / box["w"] * w).astype(int), 0, w - 1)
    v = np.clip(((y - box["y"]) / box["h"] * h).astype(int), 0, h - 1)
    return img[v, u]


def noise(shape, scale, seed):
    r = np.random.default_rng(seed).random((shape[0] // scale + 2, shape[1] // scale + 2))
    return nd.zoom(r, scale, order=3)[: shape[0], : shape[1]]


def main(src: str, out: str) -> None:
    interior = np.asarray(Image.open(ROOT / "content/village/paint/ground" / INTERIOR["source"]).convert("RGB"), float)
    for e in GP["day"]:
        if not e["source"].startswith("plots-"):
            continue
        im = np.asarray(Image.open(pathlib.Path(src) / e["source"]).convert("RGBA"), float)
        h, w = im.shape[:2]
        b = e["box"]
        ys, xs = np.mgrid[0:h, 0:w]
        meadow = sample(interior, INTERIOR["box"], b["x"] + (xs + 0.5) / w * b["w"], b["y"] + (ys + 0.5) / h * b["h"])
        inside = nd.distance_transform_edt(im[..., 3] > 128)
        depth = np.clip(inside / 18, 0, 1)
        n = 0.6 * noise((h, w), 22, 1) + 0.4 * noise((h, w), 7, 2)
        wear = np.clip((n - 0.62 + 0.3 * depth) / 0.18, 0, 1) * depth
        rgb = meadow * (1 - wear[..., None]) + meadow * WEAR * wear[..., None]
        rgb[im[..., 3] == 0] = 0  # nothing under a clear pixel: the file stays small
        o = np.dstack([np.clip(rgb, 0, 255), im[..., 3]]).astype(np.uint8)
        Image.fromarray(o, "RGBA").save(pathlib.Path(out) / e["source"], "WEBP", quality=92, method=6, exact=True)
        print(e["source"], f"wear {wear[im[..., 3] > 128].mean():.2f}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
