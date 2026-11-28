"""G8L-81: each after-still (png) beside its kit17w JPEG of the same name (left: kit, right: this task), 703 px each,
as vs-<name>.jpg in <out dir>; an after-still with no kit frame is written alone as <name>.jpg.

    python3 -I pair.py <kit17w dir> <after dir> <out dir>
"""
import pathlib, sys
from PIL import Image

kit, after, out = (pathlib.Path(a) for a in sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)
fit = lambda i, w: i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
for png in sorted(after.glob("*.png")):
    im = fit(Image.open(png).convert("RGB"), 703)
    old = kit / f"{png.stem}.jpg"
    if not old.exists():
        im.save(out / f"{png.stem}.jpg", quality=84)
        continue
    a = fit(Image.open(old).convert("RGB"), 703)
    pair = Image.new("RGB", (1406 + 8, max(a.height, im.height)), (0, 0, 0))
    pair.paste(a, (0, 0))
    pair.paste(im, (711, 0))
    pair.save(out / f"vs-{png.stem}.jpg", quality=84)
