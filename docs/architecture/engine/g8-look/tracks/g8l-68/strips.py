"""G8L-68: strips of levels 9, 10, 11, 12 at 360 px a level (the stills' phone copies, title block cut off), for the max
state by day and night and the player state by day; and the keep's ladder (its three stages, day over night).

    python3 -I strips.py <rounds dir>
"""
import pathlib, sys
from PIL import Image

out = pathlib.Path(sys.argv[1])
CUT = 0.665  # the title block starts at two thirds of the app still
for name, pat in (("strip-max-day", "level-{}-day"), ("strip-player-day", "player-{}-day"), ("strip-max-night", "level-{}-night")):
    ims = [Image.open(out / (pat.format(n) + "-phone.jpg")).convert("RGB") for n in ("09", "10", "11", "12")]
    ims = [im.crop((0, 0, im.width, round(im.height * CUT))) for im in ims]
    o = Image.new("RGB", (sum(i.width for i in ims) + 8 * 3, ims[0].height), (16, 16, 18))
    for k, im in enumerate(ims):
        o.paste(im, (k * (im.width + 8), 0))
    o.save(out / f"{name}.jpg", quality=86)

root = pathlib.Path(__file__).resolve().parents[6] / "content/village/buildings/keep"
row = []
for side, bg in (("jour", (96, 104, 84)), ("nuit", (24, 28, 36))):
    for s in ("keep_hoard", "keep_tower", "keep"):
        im = Image.open(root / f"{s}.{side}.webp").convert("RGBA")
        b = Image.new("RGBA", im.size, bg + (255,))
        b.alpha_composite(im)
        row.append(b.convert("RGB"))
w, h = row[0].size
o = Image.new("RGB", (w * 3, h * 2))
for k, im in enumerate(row):
    o.paste(im, ((k % 3) * w, (k // 3) * h))
o.resize((w * 3 * 2 // 3, h * 2 * 2 // 3), Image.LANCZOS).save(out / "ladder-keep.jpg", quality=86)
