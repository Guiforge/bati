"""G8L-71: one still (png) to its JPEGs: the still (q85, under 2 MB), `-vs-kit15` beside the kit's still at its height,
`-phone` at 360 px wide, and for the bear by day a `-heart` crop at full 3x (the map's middle, where the hall, the
campfire and the well stand) beside the kit's heart crop of that level when it has one.

    python3 -I still.py <still.png> <kit still.jpg>
"""
import os, pathlib, sys
from PIL import Image

png, kit = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
im = Image.open(png).convert("RGB")
base = str(png)[:-4]
im.save(base + ".jpg", quality=85)
im.resize((360, round(360 * im.height / im.width)), Image.LANCZOS).save(base + "-phone.jpg", quality=88)
if kit.exists():
    k = Image.open(kit).convert("RGB")
    mine = im.resize((round(im.width * k.height / im.height), k.height), Image.LANCZOS)
    pair = Image.new("RGB", (k.width + 16 + mine.width, k.height))
    pair.paste(k, (0, 0))
    pair.paste(mine, (k.width + 16, 0))
    pair.save(base + "-vs-kit15.jpg", quality=85)
if base.endswith("-day-bear"):
    # the heart: the middle of the map box, 62 % wide and a third high, above the title
    w, h = im.size
    heart = im.crop((round(w * 0.19), round(h * 0.30), round(w * 0.81), round(h * 0.64)))
    heart.save(base + "-heart.jpg", quality=85)
    level = png.name.split("-")[1]
    kh = kit.parent / f"heart-{level}-day.jpg"
    if kh.exists():
        k = Image.open(kh).convert("RGB")
        mine = heart.resize((round(heart.width * k.height / heart.height), k.height), Image.LANCZOS)
        pair = Image.new("RGB", (k.width + 16 + mine.width, k.height))
        pair.paste(k, (0, 0))
        pair.paste(mine, (k.width + 16, 0))
        pair.save(base + "-heart-vs-kit15.jpg", quality=85)
os.remove(png)
