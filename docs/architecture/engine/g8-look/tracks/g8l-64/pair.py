"""G8L-64: one still as a JPEG under 2 MB, its 360 px phone copy, and (with a kit dir) the kit's still beside it at 703 px each.

    python3 -I pair.py <png> <out dir> <name> [kit dir]
"""
import pathlib, sys
from PIL import Image

src, out, name = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), sys.argv[3]
kit = pathlib.Path(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4] else None
im = Image.open(src).convert("RGB")
fit = lambda i, w: i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
fit(im, 1080).save(out / f"{name}.jpg", quality=86)
fit(im, 360).save(out / f"phone-{name}.jpg", quality=90)
if kit and (kit / f"{name}.jpg").exists():
    a, b = fit(Image.open(kit / f"{name}.jpg").convert("RGB"), 703), fit(im, 703)
    pair = Image.new("RGB", (1406 + 8, max(a.height, b.height)), (0, 0, 0))
    pair.paste(a, (0, 0))
    pair.paste(b, (711, 0))
    pair.save(out / f"vs-kit14-{name}.jpg", quality=84)
