"""G8L-74: one still as a JPEG at its kit16 counterpart's width (1080 px when it has none), copied into the kit17 dir,
and beside the kit16 still at 703 px each when there is one.

    python3 -I pair.py <png> <out dir> <name> <kit16 dir> <kit17 dir>
"""
import pathlib, shutil, sys
from PIL import Image

src, out, name = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3]
kit, kit17 = pathlib.Path(sys.argv[4]), pathlib.Path(sys.argv[5])
im = Image.open(src).convert("RGB")
fit = lambda i, w: i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
before = kit / f"{name}.jpg"
old = Image.open(before).convert("RGB") if before.exists() else None
fit(im, old.width if old else 1080).save(out / f"{name}.jpg", quality=86)
kit17.mkdir(parents=True, exist_ok=True)
shutil.copy(out / f"{name}.jpg", kit17 / f"{name}.jpg")
if old:
    a, b = fit(old, 703), fit(im, 703)
    pair = Image.new("RGB", (1406 + 8, max(a.height, b.height)), (0, 0, 0))
    pair.paste(a, (0, 0))
    pair.paste(b, (711, 0))
    pair.save(out / f"vs-kit16-{name}.jpg", quality=84)
