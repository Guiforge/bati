"""G8L-84 pairs: G8L-80's pair80 (left the kit frame, right this task's still, JPEG) plus the level 9 proof.

    $U pair84.py <kit.jpg> <mine.png> <out.jpg> [x y w h [scale]]   # pair80's before/after
    $U pair84.py proof <dir> <out.jpg>     # this task's hero-08-day and hero-09-day side by side at the kit's 703 px
"""
import pathlib, runpy, sys

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent

if sys.argv[1] == "proof":
    d, out = sys.argv[2], sys.argv[3]
    ims = []
    for n in (8, 9):
        im = Image.open(f"{d}/hero-{n:02d}-day.png").convert("RGB")
        ims.append(im.resize((703, round(im.size[1] * 703 / im.size[0])), Image.LANCZOS))
    h = min(i.size[1] for i in ims)
    o = Image.new("RGB", (703 * 2 + 8, h), (20, 20, 20))
    for k, im in enumerate(ims):
        o.paste(im.crop((0, 0, 703, h)), (k * 711, 0))
    o.save(out, quality=85)
else:
    runpy.run_path(str(HERE.parent / "g8l-80/pair80.py"), run_name="__main__")
