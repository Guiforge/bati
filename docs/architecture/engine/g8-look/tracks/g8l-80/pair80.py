"""G8L-80 before/after pairs: the judged kit frame on the left, this task's still on the right at the kit's width,
optionally cropped (x, y, w, h in the kit frame's px, both sides), JPEG under 2 MB.

    $U pair80.py <kit.jpg> <mine.png> <out.jpg> [x y w h [scale]]
    $U pair80.py climb <dir> <light> <out.jpg> <levels...>     # the hero climb strip, 360 px a level
"""
import sys

from PIL import Image, ImageDraw


def pair(kit, mine, out, box=None, scale=1.0):
    a = Image.open(kit).convert("RGB")
    b = Image.open(mine).convert("RGB")
    b = b.resize((a.size[0], round(b.size[1] * a.size[0] / b.size[0])), Image.LANCZOS)
    h = min(a.size[1], b.size[1])
    a, b = a.crop((0, 0, a.size[0], h)), b.crop((0, 0, b.size[0], h))
    if box:
        x, y, w, hh = box
        a, b = a.crop((x, y, x + w, y + hh)), b.crop((x, y, x + w, y + hh))
    if scale != 1:
        a = a.resize((round(a.size[0] * scale), round(a.size[1] * scale)), Image.LANCZOS)
        b = b.resize(a.size, Image.LANCZOS)
    o = Image.new("RGB", (a.size[0] * 2 + 8, a.size[1]), (20, 20, 20))
    o.paste(a, (0, 0))
    o.paste(b, (a.size[0] + 8, 0))
    o.save(out, quality=85)


def climb(d, light, out, levels):
    ims = []
    for n in levels:
        im = Image.open(f"{d}/hero-{int(n):02d}-{light}.png").convert("RGB")
        im = im.resize((360, round(im.size[1] * 360 / im.size[0])), Image.LANCZOS)
        im = im.crop((0, 0, 360, round(im.size[1] * 0.68)))
        ImageDraw.Draw(im).text((8, 8), str(n), fill=(255, 255, 255))
        ims.append(im)
    h = min(i.size[1] for i in ims)
    o = Image.new("RGB", (len(ims) * 364 - 4, h), (20, 20, 20))
    for i, im in enumerate(ims):
        o.paste(im.crop((0, 0, 360, h)), (i * 364, 0))
    o.save(out, quality=82)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "climb":
        climb(a[1], a[2], a[3], a[4:])
    else:
        box = tuple(map(int, a[3:7])) if len(a) >= 7 else None
        pair(a[0], a[1], a[2], box, float(a[7]) if len(a) > 7 else 1.0)
