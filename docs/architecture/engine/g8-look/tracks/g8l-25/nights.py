"""G8L-25: two night paintings, no paid call (the judge's A6).

    python3 -I nights.py

- The mythic mill's blue flames went out at night: its night painting takes the day painting's flame pixels back (a
  self-lit flame keeps its colour by night), feathered at their edge.
- The sails by night read lighter and redder than the tower they turn on: every stage's night sails darkened and cooled
  once more (DIM, per channel), on top of G8L-19c's grade.
"""
import pathlib
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[6]
MILL = ROOT / "content/village/buildings/windmill"
DIM = (0.72, 0.72, 0.82)
# the two horn tops, art px of the mythic painting (x0, y0, x1, y1)
FLAMES = [(420, 0, 500, 90), (670, 60, 750, 160)]


def flames() -> None:
    day = Image.open(MILL / "mythic.jour.webp").convert("RGBA")
    night = Image.open(MILL / "mythic.nuit.webp").convert("RGBA")
    mask = Image.new("L", day.size, 0)
    dp, mp = day.load(), mask.load()
    for x0, y0, x1, y1 in FLAMES:
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b, a = dp[x, y]
                # the flame: bright and blue, never the pale horn under it
                if a > 0 and b > 150 and b > r + 40:
                    mp[x, y] = 255
    mask = mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    Image.composite(day, night, mask).save(MILL / "mythic.nuit.webp", "WEBP", quality=90, method=6)


def sails() -> None:
    for stage in ("rough", "solid", "grand", "legendary"):
        p = MILL / "elements" / f"sails_{stage}.nuit.webp"
        r, g, b, a = Image.open(p).convert("RGBA").split()
        out = Image.merge("RGBA", (r.point(lambda v: round(v * DIM[0])), g.point(lambda v: round(v * DIM[1])),
                                   b.point(lambda v: round(v * DIM[2])), a))
        out.save(p, "WEBP", quality=90, method=6)


if __name__ == "__main__":
    flames()
    sails()
