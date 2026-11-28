"""G8L-62: the dark squares round the stumps and logs of levels 1 to 3. They were paint, not sprites: the dressing
layers `dressing-l01.webp` (level 1) and `dressing-l01-03.webp` (1 to 3) carry each stump and log on an opaque patch of
the island's darker grass, which reads as a seam on the countryside's lighter heath. Here each piece keeps only what is
not grass (wood, cut faces) plus a soft contact shadow, and the identical stumps are thinned out (three of
the nine kept, one mirrored). Originals kept in WORK/orig62; no model call.

    uv run --no-project --with numpy --with pillow --with scipy python -I dress62.py
"""
import json, pathlib, shutil

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
GROUND = ROOT / "content/village/paint/ground"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-62/orig62"
# pieces kept per layer, by their centre's rank in reading order (top to bottom); stumps are the small round ones
DROP = {"dressing-l01.webp": {"stumps": [0, 2]}, "dressing-l01-03.webp": {"stumps": [0, 2, 3, 5]}}
MIRROR = {"dressing-l01-03.webp": 1}  # the n-th kept stump drawn mirrored


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    prov_p = GROUND / "provenance.json"
    prov = json.loads(prov_p.read_text())
    for name, drop in DROP.items():
        o = WORK / name
        if not o.exists():
            shutil.copyfile(GROUND / name, o)
        a = np.asarray(Image.open(o).convert("RGBA"), float)
        r, g, b, al = (a[..., i] for i in range(4))
        lab, n = nd.label(al > 20)
        out = np.zeros_like(a)
        objs = nd.find_objects(lab)
        stumps = [i for i, s in enumerate(objs) if max(s[0].stop - s[0].start, s[1].stop - s[1].start) < 45]
        stumps.sort(key=lambda i: (objs[i][0].start, objs[i][1].start))
        gone = {stumps[k] for k in drop["stumps"] if k < len(stumps)}
        kept_stumps = [i for i in stumps if i not in gone]
        for i, sl in enumerate(objs):
            if i in gone:
                continue
            piece = lab[sl] == i + 1
            if max(sl[0].stop - sl[0].start, sl[1].stop - sl[1].start) > 90:  # a staked plot on the island: as painted
                out[sl][piece] = a[sl][piece]
                continue
            grass = (g[sl] > r[sl] * 0.98) & (g[sl] > b[sl])
            keep = piece & ~grass
            keep = nd.binary_opening(keep, iterations=1)
            keep = nd.binary_fill_holes(nd.binary_closing(keep, iterations=2)) & piece
            soft = nd.gaussian_filter(keep.astype(float), 0.7)
            shadow = nd.gaussian_filter(nd.shift(keep.astype(float), (2, 2), order=0), 2.5) * 0.45 * piece
            alpha = np.maximum(soft, shadow) * (al[sl] / 255)
            rgb = a[sl][..., :3] * (soft / np.maximum(alpha, 1e-6))[..., None]  # the shadow is black
            px = np.dstack([np.clip(rgb, 0, 255), alpha * 255])
            if MIRROR.get(name) is not None and i in kept_stumps and kept_stumps.index(i) == MIRROR[name]:
                px = px[:, ::-1]
            reg = out[sl]
            reg[piece] = px[piece]
        o8 = out.astype(np.uint8)
        o8[o8[..., 3] == 0, :3] = 0
        Image.fromarray(o8, "RGBA").save(GROUND / name, "WEBP", quality=92, method=6, exact=True)
        tag = "; G8L-62 (docs/architecture/engine/g8-look/tracks/g8l-62/dress62.py)"
        e = prov[name]
        e["how"] = e["how"].split(tag)[0] + tag + (
            ": the grass patch round each piece cut away (only the wood kept; the staked plots, on the island, as they were, with a soft contact shadow), "
            f"{len(gone)} of the identical stumps removed, one mirrored; no model call")
        print(name, "pieces", n, "stumps", len(stumps), "dropped", len(gone))
    prov_p.write_text(json.dumps(dict(sorted(prov.items())), indent=2, ensure_ascii=False) + "\n")


main()
