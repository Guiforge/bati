"""G8L-60 sheets: sheet60.py <png-dir> <kit13-dir> <targets-dir> <out-dir>. Each level still at 1560 px high beside its
wave 13 kit still (and the night target where one exists); the heart crops of 6 and 12 by night as the kit cut them
(kit13.py: 62 % x 34 % of the 3x still round 50 %, 46 %), full size, beside the kit's; a 360 px wide phone row."""
import pathlib, sys

from PIL import Image, ImageDraw

src, kit, tdir, out = (pathlib.Path(a) for a in sys.argv[1:])
H = 1560


def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 9 * len(text) + 12, 24), fill=(0, 0, 0))
    d.text((6, 6), text, fill=(255, 255, 255))
    return im


def row(ims, name):
    w = sum(i.width for i in ims) + 8 * (len(ims) - 1)
    sheet = Image.new("RGB", (w, max(i.height for i in ims)))
    x = 0
    for i in ims:
        sheet.paste(i, (x, 0))
        x += i.width + 8
    sheet.save(out / name, "JPEG", quality=84)


phones = []
for f in sorted(src.glob("level-*.png")):
    _, n, light = f.stem.split("-")
    now = Image.open(f).convert("RGB")
    tiles = [label(Image.open(kit / f"{f.stem}.jpg").convert("RGB"), f"wave 13 {n} {light}")]
    t = tdir / f"night-{n}.jpg"
    if light == "night" and t.exists():
        ti = Image.open(t).convert("RGB")
        tiles.append(label(ti.resize((round(ti.width * H / ti.height * 0.6), round(H * 0.6))), f"target {n}"))
    tiles.append(label(now.resize((round(now.width * H / now.height), H), Image.LANCZOS), f"now {n} {light}"))
    row(tiles, f"{f.stem}.jpg")
    phones.append(label(now.resize((360, round(now.height * 360 / now.width)), Image.LANCZOS), f"{n} {light}"))
    if n in ("06", "12") and light == "night":
        w, h = round(now.width * 0.62), round(now.height * 0.34)
        cx, cy = now.width / 2, now.height * 0.46
        crop = now.crop((round(cx - w / 2), round(cy - h / 2), round(cx + w / 2), round(cy + h / 2)))
        row([label(Image.open(kit / f"heart-{n}-night.jpg").convert("RGB"), "wave 13"), label(crop, "now")],
            f"heart-{n}-night.jpg")
row(phones, "phone.jpg")
