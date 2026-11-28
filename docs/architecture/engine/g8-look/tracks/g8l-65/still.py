"""G8L-65 (from G8L-59): one still from png to JPEG (cropped to a box when given), its 360 px phone copy (full stills only), and
beside the wave 14 judge kit's counterpart of the same name (kit left, this right) as <name>-vs-kit14.jpg.

    python3 -I still.py <out-without-ext> <kitdir or ''> <x0,y0,x1,y1 or ''>
"""
import os, sys
from PIL import Image

f, kit, box = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(f + ".png").convert("RGB")
os.remove(f + ".png")
if box:
    im = im.crop(tuple(int(v) for v in box.split(",")))
im.save(f + ".jpg", quality=85)
if not box:
    im.resize((360, round(im.height * 360 / im.width)), Image.LANCZOS).save(f + "-phone.jpg", quality=88)
k = os.path.join(kit, os.path.basename(f) + ".jpg")
kb = None
if kit and box and not os.path.exists(k):  # no kit crop of this heart: the kit's full still of that level, same box
    lv = os.path.join(kit, "level-" + os.path.basename(f).split("-", 1)[1] + ".jpg")
    if os.path.exists(lv):
        full = Image.open(lv).convert("RGB")
        s = full.width / int(sys.argv[4])
        k, kb = lv, tuple(round(int(v) * s) for v in box.split(","))
if kit and os.path.exists(k):
    a = Image.open(k).convert("RGB")
    a = a.crop(kb) if kb else a
    a = a.resize((im.width, round(a.height * im.width / a.width)), Image.LANCZOS)
    h = min(a.height, im.height)
    o = Image.new("RGB", (im.width * 2 + 16, h), (16, 16, 18))
    o.paste(a.crop((0, 0, im.width, h)), (0, 0))
    o.paste(im.crop((0, 0, im.width, h)), (im.width + 16, 0))
    o = o.resize((o.width * 2 // 3, o.height * 2 // 3), Image.LANCZOS)
    o.save(f + "-vs-kit14.jpg", quality=80)
