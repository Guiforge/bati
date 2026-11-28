"""G8L-05b: contact sheets of building sprites. python3 -I contact.py OUT LIGHT CELL BUILDING... (LIGHT jour|nuit|both)
Each row is a building, each column a stage, sprites cropped to their alpha box and fit in CELL px, on dark grey, labelled."""
import pathlib, sys
from PIL import Image, ImageDraw
ROOT = pathlib.Path(__file__).resolve().parents[6]
STAGES = ["rough", "solid", "grand", "legendary", "mythic"]
out, light, cell, ids = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:]
lights = ["jour", "nuit"] if light == "both" else [light]
S = Image.new("RGB", (cell * 5 * len(lights), cell * len(ids)), (40, 40, 46))
d = ImageDraw.Draw(S)
for r, b in enumerate(ids):
    for c, s in enumerate(STAGES):
        for k, l in enumerate(lights):
            p = ROOT / f"content/village/buildings/{b}/{s}.{l}.webp"
            if not p.exists():
                continue
            im = Image.open(p).convert("RGBA")
            im = im.crop(im.getchannel("A").getbbox())
            im.thumbnail((cell - 4, cell - 16))
            x, y = (c * len(lights) + k) * cell, r * cell
            S.paste(im, (x + 2, y + 14), im)
            d.text((x + 2, y), f"{b[:12]} {s[:3]} {l[0]}", fill="white")
S.save(out)
