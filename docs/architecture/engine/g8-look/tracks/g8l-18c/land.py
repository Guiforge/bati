"""G8L-18c: the plot patches (G8L-03 `plots-lNN` dressings) of the buildings the portrait layout moved away.

    uv run --no-project --with numpy --with pillow python land.py

Each old plot's patch is erased from its dressing (alpha only, the footprint grown 0.9 cell, feathered to 1.2), so the
interior meadow under it shows: the land closes over. A dressing whose only patch was a moved building's (plots-l04, windmill and
wizard tower; plots-l07, the observatory; plots-l09, the arena) is dropped with its entry. No paid call.
"""
import json, pathlib
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[6]
GP = ROOT / "content/village/map/ground-paint.json"
DIR = ROOT / "content/village/paint/ground"
# building: old footprint corner, size, the dressing its patch is in (old layout, before 029e2d245)
OLD = {
    "farm": ([-1, 9], [2, 3], "plots-l03.webp"),
}
# alone in theirs: windmill [-1, 4] and wizard_tower [16, 1] (plots-l04), observatory [-6, 3], champion_arena [5, 17]
DROP = ["plots-l04.webp", "plots-l07.webp", "plots-l09.webp"]
GROW, FEATHER = 0.9, 0.3  # the ragged patch reaches about 0.8 cell past the footprint
# The windmill's new plot [-8, -1] 2x2 joins the island from level 4 by aheadMargin, a bump past the rims G8L-03 painted
# on the outline of levels 4 to 7: their wall and hedge ran in front of it, between the mill and the village. A gap.
RIM_GAP = ([-8, -1], [2, 2], ["rim-l04.webp", "rim-l05.webp", "rim-l06.webp", "rim-l07.webp"])
GAP, GAP_FEATHER = 2.2, 0.5


def erase(spec: dict, src: str, c: list, s: list, grow: float, feather: float) -> None:
    """The alpha of `src` cut to nothing within `grow` cells of the footprint, back to whole over `feather`."""
    e = next(e for e in spec["day"] if e["source"] == src)
    b = e["box"]
    im = Image.open(DIR / src).convert("RGBA")
    k = im.width / b["w"]
    ys, xs = np.mgrid[0 : im.height, 0 : im.width]
    x, y = b["x"] + (xs + 0.5) / k, b["y"] + (ys + 0.5) / k
    u, v = x / 48, 2 * y / 48
    gx, gy = v + u, v - u
    dx = np.maximum.reduce([c[0] - gx, np.zeros_like(gx), gx - (c[0] + s[0])])
    dy = np.maximum.reduce([c[1] - gy, np.zeros_like(gy), gy - (c[1] + s[1])])
    keep = np.clip((np.hypot(dx, dy) - grow) / feather, 0, 1)
    keep = keep * keep * (3 - 2 * keep)
    a = np.array(im)
    before = (a[..., 3] > 10).sum()
    a[..., 3] = (a[..., 3] * keep).astype(np.uint8)
    Image.fromarray(a).save(DIR / src, "WEBP", quality=92, method=6, exact=True)
    print(src, "opaque px", before, "->", (a[..., 3] > 10).sum())


def main() -> None:
    spec = json.loads(GP.read_text())
    for c, s, src in OLD.values():
        erase(spec, src, c, s, GROW, FEATHER)
    for src in RIM_GAP[2]:
        erase(spec, src, RIM_GAP[0], RIM_GAP[1], GAP, GAP_FEATHER)
    spec["day"] = [e for e in spec["day"] if e["source"] not in DROP]
    for src in DROP:
        (DIR / src).unlink(missing_ok=True)
    GP.write_text(json.dumps(spec, indent=2) + "\n")
    pp = DIR / "provenance.json"
    prov = json.loads(pp.read_text())
    for src in DROP:
        prov.pop(src, None)
    for src in {v[2] for v in OLD.values()} | set(RIM_GAP[2]):
        if "G8L-18c" not in prov[src]["how"]:
            what = "a gap at the windmill's new plot" if src.startswith("rim") else "the patches of the buildings moved away"
            prov[src]["how"] += f"; G8L-18c (tracks/g8l-18c/land.py): {what} erased (alpha only)"
    pp.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
