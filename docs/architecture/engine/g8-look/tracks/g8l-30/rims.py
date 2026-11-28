"""G8L-30: the island outlines (paint list items 12 to 15). G8L-03's rims (`rim-l01` to `rim-l08`) follow the outline
of the layout before G8L-26: where a level gained land since, the old edge band (a hedge, a dry-stone wall, a bank)
now runs across the island, as the wall round the wizard tower's plateau at level 4.

    cp land.ts.txt land.ts; npx tsx tracks/g8l-30/land.ts <n> -638 -230 1156 748 <cache>/landmask-<n>.png   # for n in 1..8, first
    uv run --no-project --with numpy --with pillow python -I rims.py

Each rim's alpha is cut where the rim lies deeper than INSET dp inside the level's land (its ground tiles, no paint),
back to whole over FEATHER dp, in connected pieces of at least MIN_PX dp^2 only (a few dp of a bay's fill reaching in
is G8L-03's on purpose). Under a cut the interior meadow shows, as under G8L-18c's windmill gap. Where a level lost
land the old band now lies past the edge, over the wild ground, and is kept: it reads as a field boundary there. Run
once on the committed rims (it multiplies alpha). No paid call.
"""
import json, pathlib
import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[6]
DIR = ROOT / "content/village/paint/ground"
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-30"
INSET, FEATHER, MIN_PX = 10, 8, 300  # dp, dp, dp^2
BOX = (1156, 748)  # the rims' and land masks' map box, dp


def erode(m: np.ndarray, r: int) -> np.ndarray:
    return np.array(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(2 * r + 1))) > 128


def dilate(m: np.ndarray, r: int) -> np.ndarray:
    return np.array(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(2 * r + 1))) > 128


def components(m: np.ndarray, min_px: int) -> np.ndarray:
    """The pixels of `m` in 4-connected pieces of at least min_px."""
    lab = np.zeros(m.shape, np.int32)
    keep = np.zeros(m.shape, bool)
    h, w = m.shape
    n = 0
    for y0, x0 in zip(*np.nonzero(m)):
        if lab[y0, x0]:
            continue
        n += 1
        stack, px = [(y0, x0)], []
        lab[y0, x0] = n
        while stack:
            y, x = stack.pop()
            px.append((y, x))
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and m[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n
                    stack.append((yy, xx))
        if len(px) >= min_px:
            ys, xs = zip(*px)
            keep[list(ys), list(xs)] = True
    return keep


def main() -> None:
    prov_p = DIR / "provenance.json"
    prov = json.loads(prov_p.read_text())
    for n in range(1, 9):
        src = f"rim-l{n:02d}.webp"
        land = np.array(Image.open(CACHE / f"landmask-{n}.png").resize(BOX)) > 128  # 1 px per dp
        im = Image.open(DIR / src).convert("RGBA")
        rim = np.array(im.getchannel("A").resize(BOX)) > 120
        deep = erode(land, INSET)
        cut = components(rim & deep, MIN_PX)
        # depth past INSET, in dp, approximated by successive erosions, then a smooth fade
        depth = np.zeros(BOX[::-1], np.float32)
        layer = deep
        for d in range(1, FEATHER + 1):
            layer = erode(layer, 1)
            depth += layer
        t = np.clip(depth / FEATHER, 0, 1)
        zone = dilate(cut, FEATHER) & deep
        k = np.where(zone, 1 - t * t * (3 - 2 * t), 1).astype(np.float32)
        kk = np.array(Image.fromarray((k * 255).astype(np.uint8)).resize(im.size, Image.BILINEAR), np.float32) / 255
        a = np.array(im)
        before = int((a[..., 3] > 10).sum())
        a[..., 3] = (a[..., 3] * kk).astype(np.uint8)
        Image.fromarray(a).save(DIR / src, "WEBP", quality=92, method=6, exact=True)
        print(src, "cut dp^2", int(cut.sum()), "opaque px", before, "->", int((a[..., 3] > 10).sum()))
        if "G8L-30" not in prov[src]["how"]:
            prov[src]["how"] += "; G8L-30 (tracks/g8l-30/rims.py): the old edge band where the frozen layout's land now runs, erased (alpha only)"
    prov_p.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
