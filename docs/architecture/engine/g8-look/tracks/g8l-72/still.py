"""G8L-72: one still (png) to JPEG q85, `-phone` (360 px wide) and `-vs-g8l68` (G8L-68's still of the same level, light
and state left, this right, at that still's height).

    python3 -I still.py <still.png>
"""
import os, pathlib, sys
from PIL import Image

png = pathlib.Path(sys.argv[1])
im = Image.open(png).convert("RGB")
base = str(png)[:-4]
im.save(base + ".jpg", quality=85)
im.resize((360, round(360 * im.height / im.width)), Image.LANCZOS).save(base + "-phone.jpg", quality=88)
old = pathlib.Path(__file__).resolve().parents[2] / "rounds/g8l-68" / ("-".join(png.stem.split("-")[:3]) + ".jpg")
if old.exists():
    k = Image.open(old).convert("RGB")
    mine = im.resize((round(im.width * k.height / im.height), k.height), Image.LANCZOS)
    pair = Image.new("RGB", (k.width + 16 + mine.width, k.height))
    pair.paste(k, (0, 0))
    pair.paste(mine, (k.width + 16, 0))
    pair.resize((pair.width * 2 // 3, pair.height * 2 // 3), Image.LANCZOS).save(base + "-vs-g8l68.jpg", quality=82)
os.remove(png)
