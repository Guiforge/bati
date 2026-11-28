"""G8L-48: 3x crops (nearest-neighbour, the stills' own pixels) of the monument and its yard at 10, 11, 12 and of the
campfire's legendary (level 9) and new mythic (level 12), day and night. Boxes are regions of the app-view stills
(581 x 1290). python3 -I crops.py
"""
import pathlib
from PIL import Image

D = pathlib.Path(__file__).resolve().parent
MON = (0, 470, 250, 780)
FIRE = {9: (215, 520, 370, 670), 12: (215, 520, 370, 670)}


def sheet(cells, out):
    w = max(c.width for c in cells)
    h = max(c.height for c in cells)
    s = Image.new("RGB", (w * len(cells) + 12 * (len(cells) - 1), h), (20, 20, 24))
    for i, c in enumerate(cells):
        s.paste(c, (i * (w + 12), 0))
    s.save(D / out)
    print(out)


def crop(name, box):
    im = Image.open(D / name).convert("RGB").crop(box)
    return im.resize((im.width * 3, im.height * 3), Image.NEAREST)


for light in ("day", "night"):
    sheet([crop(f"after-level-{n:02d}-{light}.png", MON) for n in (10, 11, 12)], f"crop3x-monument-10-11-12-{light}.png")
    sheet([crop(f"after-level-{n:02d}-{light}.png", FIRE[n]) for n in (9, 12)], f"crop3x-campfire-legendary-mythic-{light}.png")
