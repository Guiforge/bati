#!/usr/bin/env python3
"""G8L-93 pairs: kit20 (left) and this task (right) side by side, JPEG under 2 MB; the strip as two rows; the coin crop.
Usage: pair.py <kit20 dir (jpg)> <raw dir (png)> <out dir>"""
import io, sys
from pathlib import Path
from PIL import Image, ImageDraw

kit, raw, out = (Path(a) for a in sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)

def save(im, path):
    q = 88
    while True:
        buf = io.BytesIO(); im.save(buf, "JPEG", quality=q)
        if buf.tell() < 2_000_000 or q < 50: break
        q -= 6
    path.write_bytes(buf.getvalue())

def fit(im, h):
    return im.convert("RGB").resize((round(im.width * h / im.height), h), Image.LANCZOS)

def row(ims, h, gap=16):
    ims = [fit(i, h) for i in ims]
    r = Image.new("RGB", (sum(i.width for i in ims) + gap * (len(ims) - 1), h), (12, 12, 14))
    x = 0
    for i in ims: r.paste(i, (x, 0)); x += i.width + gap
    return r

names = ["hero-08-day", "hero-10-day", "hero-12-day", "ready-06-day", "ready-12-day", "half-12-hero-day",
         "walk-04-hero-day", "walk-06-hero-day", "walk-08-hero-day", "walk-12-hero-day", "walk-12-hero-night",
         "walk-12-max-day"]
for n in names:
    h = 1100 if n.startswith("walk-") else 1600
    save(row([Image.open(kit / f"{n}.jpg"), Image.open(raw / f"{n}.png")], h), out / f"vs-{n}.jpg")
# close-12-heart: kit20 has it as the right half of vs19-close-12-heart
v = Image.open(kit / "vs19-close-12-heart.jpg")
save(row([v.crop((v.width - (v.width - 12) // 2, 0, v.width, v.height)), Image.open(raw / "close-12-heart.png")], 1600),
     out / "vs-close-12-heart.jpg")
# the strip: kit20's row above, this task's below
s = Image.open(kit / "strip-12-hero-day.jpg")
after = row([Image.open(raw / f"strip-{k}.png") for k in ("1-opening", "2-half", "3-pinch")], 1066, 8)
both = Image.new("RGB", (max(s.width, after.width), s.height + 24 + round(after.height * s.width / after.width)), (12, 12, 14))
both.paste(s, (0, 0)); both.paste(after.resize((s.width, round(after.height * s.width / after.width)), Image.LANCZOS), (0, s.height + 24))
save(both, out / "vs-strip-12-hero-day.jpg")
# the coins at one pinch, 3x: a "2/3" and a "9", cut round their middles (args: name:x:y, px of the raw still)
if len(sys.argv) > 4:
    crops = []
    for spec in sys.argv[4:]:
        name, x, y = spec.split(":"); x, y = float(x), float(y)
        im = Image.open(raw / f"{name}.png").convert("RGB")
        c = im.crop((round(x - 60), round(y - 45), round(x + 60), round(y + 45)))
        crops.append(c.resize((c.width * 3, c.height * 3), Image.NEAREST))
    save(row(crops, crops[0].height, 24), out / "coins-3x.jpg")
