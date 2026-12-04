"""G8L-92 before/after pairs: kit20's frame left, this branch's right, JPEG under 2 MB into rounds/g8l-92/.

    python3 -I pairs92.py <kit20 dir> <raw dir>
"""
import pathlib, sys

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parents[1] / "rounds/g8l-92"
kit, raw = map(pathlib.Path, sys.argv[1:3])
W = 703


def frame(p):
    im = Image.open(p).convert("RGB")
    return im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)


def save(o, name):
    q = 88
    while True:
        o.save(OUT / f"{name}.jpg", quality=q)
        if (OUT / f"{name}.jpg").stat().st_size < 2_000_000 or q < 60:
            break
        q -= 6
    print(name)


def row(name, frames, w=W):
    ims = [frame(f) if w == W else Image.open(f).convert("RGB") for f in frames]
    o = Image.new("RGB", (sum(i.width for i in ims) + 8 * (len(ims) - 1), max(i.height for i in ims)), (20, 20, 20))
    x = 0
    for i in ims:
        o.paste(i, (x, 0))
        x += i.width + 8
    save(o, name)


OUT.mkdir(parents=True, exist_ok=True)
for n in ("hero-09-day", "hero-09-night", "hero-07-day", "hero-12-day", "walk-09-hero-day-watchtower",
          "walk-12-hero-day-keep", "close-12-edge", "half-12-hero-day"):
    row(f"vs-{n}", [kit / f"{n}.jpg", raw / f"{n}.png"])
row("proof-08-09-day", [raw / "hero-08-day.png", raw / "hero-09-day.png"])  # this branch, 8 beside 9
Image.open(kit / "proof-08-09-day.jpg").save(OUT / "proof-08-09-day-before.jpg", quality=88)
row("proof-04-05-day", [raw / "hero-04-day.png", raw / "hero-05-day.png"])  # this branch, 4 beside 5
Image.open(kit / "proof-04-05-day.jpg").save(OUT / "proof-04-05-day-before.jpg", quality=88)
strip = [raw / f"strip-{i}.png" for i in (1, 2, 3)]
row("strip-12-hero-day-after", strip)
Image.open(kit / "strip-12-hero-day.jpg").save(OUT / "strip-12-hero-day-before.jpg", quality=88)
