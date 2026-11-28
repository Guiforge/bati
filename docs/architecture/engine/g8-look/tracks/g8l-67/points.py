"""G8L-67: a stage's day painting with a 32 px grid (labels every 64 px, canvas px) and the hand.json points named for
that stage drawn on it, cropped to the painting, scaled x2, to move points onto new art by eye.

    python3 -I points.py <building> <stage> <out.png> [regex of point names]
"""
import json, pathlib, re, sys
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[6]
b, s, out, *rx = sys.argv[1:]
d = ROOT / "content/village/buildings" / b
im = Image.open(d / f"{s}.jour.webp").convert("RGBA")
bg = Image.new("RGBA", im.size, (70, 90, 60, 255))
bg.alpha_composite(im)
dr = ImageDraw.Draw(bg)
for x in range(0, im.width, 32):
    dr.line([(x, 0), (x, im.height)], fill=(255, 255, 255, 60 if x % 64 else 140))
for y in range(0, im.height, 32):
    dr.line([(0, y), (im.width, y)], fill=(255, 255, 255, 60 if y % 64 else 140))
pts = json.loads((d / "hand.json").read_text())["points"]
pat = re.compile(rx[0] if rx else f"{s}|anchor")
for k, (x, y) in pts.items():
    if pat.search(k):
        dr.ellipse([x - 6, y - 6, x + 6, y + 6], outline=(255, 0, 0, 255), width=3)
        dr.text((x + 8, y - 6), k, fill=(255, 255, 0, 255))
bb = im.getchannel("A").getbbox()
x0, y0 = max(0, bb[0] - 40) // 64 * 64, max(0, bb[1] - 40) // 64 * 64
crop = bg.crop((x0, y0, min(im.width, bb[2] + 40), min(im.height, bb[3] + 20)))
crop = crop.resize((crop.width * 2, crop.height * 2), Image.LANCZOS)
dl = ImageDraw.Draw(crop)
for x in range(x0, x0 + crop.width // 2, 64):
    dl.text(((x - x0) * 2 + 2, 2), str(x), fill=(255, 255, 255, 255))
for y in range(y0, y0 + crop.height // 2, 64):
    dl.text((2, (y - y0) * 2 + 2), str(y), fill=(255, 255, 255, 255))
crop.convert("RGB").save(out)
