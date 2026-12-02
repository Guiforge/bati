#!/usr/bin/env python3
"""Self-check of relight.py. Run: python3 -I scripts/bld/test_relight.py"""
import io
import pathlib
import sys

from PIL import Image, ImageDraw

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parents[1] / d) for d in ("iso", "bld")]
import relight as R  # noqa: E402
from famille_jour import nuit  # noqa: E402


def mur(pane: bool) -> Image.Image:
    """A dark timber wall on a transparent canvas, with a soft edge, and maybe one pane painted lit by day."""
    im = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle((20, 20, 139, 139), fill=(70, 55, 45, 255))
    d.rectangle((18, 18, 141, 141), outline=(70, 55, 45, 120))  # a half-transparent rim
    if pane:
        d.rectangle((70, 70, 85, 89), fill=(245, 175, 60, 255))  # amber, lit
        d.line((77, 70, 77, 89), fill=(30, 20, 15, 255), width=2)  # its mullion
    return im


def webp(im: Image.Image) -> bytes:
    b = io.BytesIO()
    im.save(b, "WEBP", quality=90, method=6)
    return b.getvalue()


lit, plain = mur(True), mur(False)
for im in (lit, plain):
    assert R.rallumer(im).getchannel("A").tobytes() == im.getchannel("A").tobytes(), "alpha moved"

# a pane lit by day stays lit at night, its mullion stays dark, and a little warm light spills on the wall
n, g = R.rallumer(lit), nuit(lit, None)
pane = (73, 80)
assert sum(n.getpixel(pane)[:3]) >= sum(lit.getpixel(pane)[:3]) * 0.95, (n.getpixel(pane), lit.getpixel(pane))
assert sum(g.getpixel(pane)[:3]) < sum(lit.getpixel(pane)[:3]) * 0.7, "the plain grade was supposed to dim it"
assert sum(n.getpixel((77, 80))[:3]) < 200, n.getpixel((77, 80))
assert n.getpixel((64, 80))[0] > g.getpixel((64, 80))[0], "no halo beside the pane"
assert n.getpixel((30, 30)) == g.getpixel((30, 30)), "the halo reached the far corner"
assert R.allumes(lit) >= 100 and R.allumes(plain) == 0

# nothing lit by day: the plain grade, byte for byte
assert R.rallumer(plain).tobytes() == nuit(plain, None).tobytes()

# a cool glow (green magic fire) is graded dull by the warm key alone, kept lit with its hue band, halo of its own colour
vert = mur(False)
ImageDraw.Draw(vert).rectangle((70, 70, 85, 89), fill=(120, 240, 110, 255))
assert sum(R.rallumer(vert).getpixel(pane)[:3]) < sum(vert.getpixel(pane)[:3]) * 0.7
VERT = {"teinte": (70, 200), "sat": (0.15, 0.30), "val": (0.55, 0.70), "zones": [(60, 60, 95, 99)]}
f = R.rallumer(vert, froid=VERT)
assert sum(f.getpixel(pane)[:3]) >= sum(vert.getpixel(pane)[:3]) * 0.95, f.getpixel(pane)
assert f.getpixel((64, 80))[1] > nuit(vert, None).getpixel((64, 80))[1], "no green halo beside the glow"
assert R.rallumer(plain, froid=VERT).tobytes() == nuit(plain, None).tobytes()
# a list of glows (the quarry's crystal and gold veins): one entry in a list is that entry
assert R.rallumer(vert, froid=[VERT]).tobytes() == f.tobytes()

# twice gives the same bytes
assert webp(R.rallumer(lit)) == webp(R.rallumer(lit))

# the provenance sentence swaps once and keeps the edge note behind it
note = " The edge of the ground was cleaned by mask."
assert R.how(R.GRADE + note) == R.RELIT + note == R.how(R.how(R.GRADE + note))
print("relight ok")
