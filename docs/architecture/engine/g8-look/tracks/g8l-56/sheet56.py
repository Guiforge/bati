"""G8L-56: one sheet, before | target | now, each cropped as targets56.py crops (top 2160 px of the 3x map box) and
shown 512 px wide. Usage: sheet56.py <before.png> <targets-dir> <now.png> <out.jpg>; the target is the night-NN or
gold-NN of the level when it exists."""
import pathlib, sys

from PIL import Image, ImageDraw

before, tdir, now, out = sys.argv[1:]
name = pathlib.Path(now).stem  # src-NN-light
_, n, light = name.split("-")
target = pathlib.Path(tdir) / f"{'night' if light == 'night' else 'gold'}-{n}.jpg"
W, H = 512, 640


def tile(p, label):
    im = Image.open(p).convert("RGB")
    if im.height > 2000:
        im = im.crop((0, 0, im.width, 2160))
    if abs(im.width / im.height - W / H) > 0.02:  # a target the model framed wider: its middle, at the sheet's ratio
        w = round(im.height * W / H)
        im = im.crop(((im.width - w) // 2, 0, (im.width - w) // 2 + w, im.height))
    im = im.resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 150, 22), fill=(0, 0, 0))
    d.text((6, 5), label, fill=(255, 255, 255))
    return im


tiles = [tile(before, f"before {n} {light}")]
if target.exists():
    tiles.append(tile(target, f"target {target.stem}"))
tiles.append(tile(now, f"now {n} {light}"))
sheet = Image.new("RGB", (W * len(tiles) + 8 * (len(tiles) - 1), H), (0, 0, 0))
for i, t in enumerate(tiles):
    sheet.paste(t, (i * (W + 8), 0))
sheet.save(out, quality=85)
