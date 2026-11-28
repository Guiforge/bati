"""G8L-76's sheets from stills.sh's pngs (kit16 names and sizes).

    U="uv run --no-project --with numpy --with pillow python -I"
    $U sheet76.py climb <dir> <state> <light> <out.jpg>       # 1 to 12, 6 x 2, 520 px a level
    $U sheet76.py level <dir> <state> <light> <n> <out.jpg>   # one level at 703 px
    $U sheet76.py pair <a.png> <b.png> <out.jpg> [x y w h]    # before | after, optional crop in 703-px coordinates
"""
import sys

from PIL import Image, ImageDraw


def still(d, st, light, n):
    return Image.open(f"{d}/{st}-{n:02d}-{light}.png").convert("RGB")


def climb(d, st, light, out):
    w, h = 520, 1155
    o = Image.new("RGB", (6 * w, 2 * h))
    for i in range(12):
        o.paste(still(d, st, light, i + 1).resize((w, h), Image.LANCZOS), ((i % 6) * w, (i // 6) * h))
    o.save(out, quality=84)


def level(d, st, light, n, out):
    im = still(d, st, light, n)
    im.resize((703, round(im.size[1] * 703 / im.size[0])), Image.LANCZOS).save(out, quality=86)


def pair(a, b, out, crop=None):
    ims = []
    for f in (a, b):
        im = Image.open(f).convert("RGB")
        im = im.resize((703, round(im.size[1] * 703 / im.size[0])), Image.LANCZOS) if im.size[0] != 703 else im
        if crop:
            x, y, w, h = crop
            im = im.crop((x, y, x + w, y + h))
            if w < 500:
                im = im.resize((im.size[0] * 2, im.size[1] * 2), Image.LANCZOS)
        ims.append(im)
    W, H = ims[0].size
    o = Image.new("RGB", (2 * W + 12, H), (20, 20, 20))
    o.paste(ims[0], (0, 0))
    o.paste(ims[1], (W + 12, 0))
    dr = ImageDraw.Draw(o)
    dr.text((8, 8), "before", fill=(255, 255, 255))
    dr.text((W + 20, 8), "after", fill=(255, 255, 255))
    o.save(out, quality=86)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "climb":
        climb(a[1], a[2], a[3], a[4])
    elif a[0] == "level":
        level(a[1], a[2], a[3], int(a[4]), a[5])
    else:
        pair(a[1], a[2], a[3], tuple(map(int, a[4:8])) if len(a) > 4 else None)
