"""G8L-43 round 2: the forest masses (defect 8, the same white-blue clump copied). decor.json's forestMasses swaps the
pale birches (bouleaux, which the recede and the day veil turned white-blue) for the dense broadleaf, so the masses
cycle through four darker variants; each used mass gets a painted contact shadow on its day source: the lowest third
of its silhouette, spread, pushed to the right (the light is from the left) and blurred, in the shadow colour of the
style bible (#2E3552) at 45 %, under the painting. `npm run content` re-derives .recul and .nuit.

    uv run --no-project --with numpy --with pillow --with scipy python -I forest.py <dir of the original sources>
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).resolve().parents[6]
FORET = ROOT / "assets/images/village/iso/foret"
SHADOW = np.array([0x2E, 0x35, 0x52], float)
NAMES = ["feuillus", "melangee", "dense", "bord_coniferes"]


def main(src: str) -> None:
    led = ROOT / "scripts/provenance.json"
    prov = json.loads(led.read_text())
    for n in [m for m in NAMES if (pathlib.Path(src) / f"{m}.webp").exists()]:  # round 3: only the sources given
        a = np.asarray(Image.open(pathlib.Path(src) / f"{n}.webp").convert("RGBA"), float)
        al = a[..., 3] / 255
        h, w = al.shape
        rows = np.where(al.max(1) > 0.5)[0]
        top, bot = rows.min(), rows.max()
        base = al.copy()
        base[: int(bot - (bot - top) / 3)] = 0
        base = nd.grey_dilation(base, size=(5, 25))
        base = nd.shift(base, (0, w * 0.05), order=1)
        sh = np.clip(nd.gaussian_filter(base, (4, 10)) * 0.45, 0, 0.45)
        out_a = al + sh * (1 - al)
        rgb = (a[..., :3] * al[..., None] + SHADOW * (sh * (1 - al))[..., None]) / np.maximum(out_a, 1e-6)[..., None]
        o = np.dstack([np.clip(rgb, 0, 255), np.round(out_a * 255)]).astype(np.uint8)
        o[o[..., 3] == 0, :3] = 0
        Image.fromarray(o, "RGBA").save(FORET / f"{n}.webp", "WEBP", quality=90, method=6, exact=True)
        key = f"assets/images/village/iso/foret/{n}.webp"
        prov[key]["how"] += "; G8L-43 round 2 (docs/architecture/engine/g8-look/tracks/g8l-43/forest.py): a painted contact shadow under the mass, toward the right, #2E3552 at 45 %, no model call"
        print(n)
    led.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main(sys.argv[1])
