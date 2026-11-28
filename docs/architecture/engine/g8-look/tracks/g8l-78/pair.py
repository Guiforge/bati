"""G8L-78: each after-still as a JPEG (1080 px wide) into <out dir> and the kit17 dir, and beside its before-still
(same name, rendered on the branch's starting commit) as vs-before-<name>.jpg, 703 px each.

    python3 -I pair.py <before dir> <after dir> <out dir> <kit17 dir>
"""
import pathlib, shutil, sys
from PIL import Image

before, after, out, kit17 = (pathlib.Path(a) for a in sys.argv[1:5])
out.mkdir(parents=True, exist_ok=True)
kit17.mkdir(parents=True, exist_ok=True)
fit = lambda i, w: i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
for png in sorted(after.glob("selected-*.png")):
    name = png.stem
    im = Image.open(png).convert("RGB")
    fit(im, 1080).save(out / f"{name}.jpg", quality=86)
    shutil.copy(out / f"{name}.jpg", kit17 / f"{name}.jpg")
    old = before / png.name
    if old.exists():
        a, b = fit(Image.open(old).convert("RGB"), 703), fit(im, 703)
        pair = Image.new("RGB", (1406 + 8, max(a.height, b.height)), (0, 0, 0))
        pair.paste(a, (0, 0))
        pair.paste(b, (711, 0))
        pair.save(out / f"vs-before-{name}.jpg", quality=84)
