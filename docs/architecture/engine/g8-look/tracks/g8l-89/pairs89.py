"""G8L-89 before/after pairs: kit19's frame left, this branch's right, JPEG under 2 MB into rounds/g8l-89/.

    python3 -I pairs89.py <kit19 dir> <raw dir>
"""
import pathlib, sys

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parents[1] / "rounds/g8l-89"
kit, raw = map(pathlib.Path, sys.argv[1:3])
W = 703


def frame(p):
    im = Image.open(p).convert("RGB")
    return im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)


def pair(name, left, right):
    a, b = frame(left), frame(right)
    o = Image.new("RGB", (2 * W + 8, max(a.height, b.height)), (20, 20, 20))
    o.paste(a, (0, 0))
    o.paste(b, (W + 8, 0))
    q = 88
    while True:
        o.save(OUT / f"{name}.jpg", quality=q)
        if (OUT / f"{name}.jpg").stat().st_size < 2_000_000 or q < 60:
            break
        q -= 6
    print(name)


OUT.mkdir(parents=True, exist_ok=True)
for n in ("hero-04-day", "hero-05-day", "hero-08-day", "hero-09-day", "hero-10-day", "hero-11-day", "hero-12-day",
          "hero-09-night", "hero-12-night", "close-12-heart", "walk-09-hero-day-watchtower", "walk-12-hero-day-keep",
          "walk-12-hero-night-keep"):
    pair(f"vs-{n}", kit / f"{n}.jpg", raw / f"{n}.png")
pair("proof-08-09-day", raw / "hero-08-day.png", raw / "hero-09-day.png")  # this branch, 8 beside 9
pair("step-04-05-day", raw / "hero-04-day.png", raw / "hero-05-day.png")  # this branch, 4 beside 5
Image.open(kit / "proof-08-09-day.jpg").save(OUT / "proof-08-09-day-before.jpg", quality=88)  # kit19's, 8 beside 9
