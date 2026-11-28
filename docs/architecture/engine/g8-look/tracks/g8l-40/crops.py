"""G8L-40: 3x crops of the monument at levels 10 and 12, before | after side by side, nearest-neighbour (the still's
own pixels). Boxes are the monument's region in the opening still (png --view app, 486 x 1077).

    python3 -I crops.py
"""
import pathlib
from PIL import Image

D = pathlib.Path(__file__).resolve().parent
BOX = {10: (130, 340, 340, 640), 12: (130, 240, 340, 640)}
for n, box in BOX.items():
    w, h = box[2] - box[0], box[3] - box[1]
    sheet = Image.new("RGB", (w * 6 + 12, h * 3), (20, 20, 24))
    for i, tag in enumerate(("before", "after")):
        im = Image.open(D / f"{tag}-level-{n:02d}-day.png").convert("RGB").crop(box)
        sheet.paste(im.resize((w * 3, h * 3), Image.NEAREST), (i * (w * 3 + 12), 0))
    sheet.save(D / f"crop3x-monument-level-{n:02d}-before-after.png")
    print(D / f"crop3x-monument-level-{n:02d}-before-after.png")
