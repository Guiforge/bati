"""G8L-21: the capstone's blockout, at the piece scale (4.5 px per dp, 0.2223 dp per px), light from the upper left.

    python3 -I blockout.py <out.png> [--green] [--scaffold]

A 1x1 plot (the strip between the north street and the stream, at the street's end): a stepped plinth, a tall
pedestal hung with two banners, a bronze hero raising a sword, two iron braziers on the first step. The canvas is
448 x 960; the foot (the cell's front corner) sits on the props' 212/220 line, so the blockout wires as a `piece_`
prop as is and the painted sprite keeps its geometry.
"""
import sys
from PIL import Image, ImageDraw

W, H = 448, 960
K = 4.5  # px per dp
FOOT = (W / 2, H * 212 / 220)
C = (FOOT[0], FOOT[1] - 12 * K)  # the cell's centre: half a 1-cell diamond above its front corner


def p(gx, gy, z=0.0):
    """Grid offsets (cells) from the cell centre and height (dp), to px."""
    return (C[0] + (gx - gy) * 24 * K, C[1] + (gx + gy) * 12 * K - z * K)


def box(d, a, z0, h, top, left, right):
    d.polygon([p(-a, a, z0), p(a, a, z0), p(a, a, z0 + h), p(-a, a, z0 + h)], fill=left)
    d.polygon([p(a, a, z0), p(a, -a, z0), p(a, -a, z0 + h), p(a, a, z0 + h)], fill=right)
    d.polygon([p(-a, -a, z0 + h), p(a, -a, z0 + h), p(a, a, z0 + h), p(-a, a, z0 + h)], fill=top)


STONE = dict(top=(200, 184, 156, 255), left=(182, 164, 134, 255), right=(116, 100, 82, 255))
TOP_Z = 6 + 6 + 66 + 5


def draw(green: bool, scaffold: bool) -> Image.Image:
    im = Image.new("RGBA", (W, H), (0, 180, 0, 255) if green else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([p(-0.4, 0.62), p(0.75, 0.62), p(0.75, -0.5), p(0.2, -0.55)], fill=(40, 52, 30, 255))  # contact shadow
    box(d, 0.5, 0, 6, **STONE)
    box(d, 0.4, 6, 6, **STONE)
    box(d, 0.24, 12, 66, **STONE)
    box(d, 0.3, 78, 5, **STONE)  # cornice
    if not scaffold:
        for gx, gy in ((-0.24, 0.24), (0.24, 0.24)):  # banners down the two front faces
            x, y = p(gx, gy, 74)
            d.polygon([(x - 18, y), (x + 18, y), (x + 18, y + 170), (x, y + 150), (x - 18, y + 170)], fill=(150, 30, 26, 255))
    for gx, gy in ((-0.4, 0.4), (0.4, -0.4)):  # braziers on the first step's side corners
        x, y = p(gx, gy, 6)
        d.rectangle([x - 4, y - 90, x + 4, y], fill=(52, 46, 44, 255))
        d.polygon([(x - 24, y - 94), (x + 24, y - 94), (x + 13, y - 76), (x - 13, y - 76)], fill=(70, 60, 54, 255))
        if not scaffold:
            d.polygon([(x - 20, y - 96), (x, y - 150), (x + 20, y - 96)], fill=(250, 150, 40, 255))
    bx, by = p(0, 0, TOP_Z)
    s = K
    if scaffold:
        # the hero under canvas: a draped shape the statue's size, a timber scaffold around the pedestal
        d.polygon([(bx - 18 * s, by), (bx - 14 * s, by - 60 * s), (bx - 4 * s, by - 74 * s), (bx + 8 * s, by - 72 * s),
                   (bx + 16 * s, by - 56 * s), (bx + 16 * s, by)], fill=(196, 186, 160, 255))
        wood = (120, 84, 52, 255)
        for gx, gy in ((-0.42, 0.42), (0.42, 0.42), (0.42, -0.42), (-0.42, -0.42)):
            x, y = p(gx, gy, 6)
            d.rectangle([x - 4, y - 420, x + 4, y], fill=wood)
        for z in (30, 60, 90, 120):
            d.line([p(-0.42, 0.42, z), p(0.42, 0.42, z), p(0.42, -0.42, z)], fill=wood, width=7)
        return im
    bronze, dark = (150, 108, 60, 255), (96, 66, 40, 255)
    d.polygon([(bx - 9 * s, by), (bx - 3 * s, by - 32 * s), (bx + 3 * s, by - 32 * s), (bx + 9 * s, by)], fill=dark)
    d.polygon([(bx - 15 * s, by - 2 * s), (bx - 10 * s, by - 50 * s), (bx + 10 * s, by - 50 * s), (bx + 6 * s, by - 2 * s)], fill=(120, 40, 36, 255))
    d.polygon([(bx - 9 * s, by - 28 * s), (bx - 10 * s, by - 53 * s), (bx + 10 * s, by - 53 * s), (bx + 9 * s, by - 28 * s)], fill=bronze)
    d.ellipse([bx - 5 * s, by - 64 * s, bx + 5 * s, by - 53 * s], fill=bronze)
    d.polygon([(bx + 8 * s, by - 51 * s), (bx + 13 * s, by - 72 * s), (bx + 17 * s, by - 71 * s), (bx + 12 * s, by - 49 * s)], fill=bronze)
    d.polygon([(bx + 13 * s, by - 71 * s), (bx + 19 * s, by - 106 * s), (bx + 21 * s, by - 105 * s), (bx + 17 * s, by - 70 * s)], fill=(200, 196, 186, 255))
    d.ellipse([bx - 24 * s, by - 42 * s, bx - 11 * s, by - 25 * s], fill=(110, 84, 50, 255))
    return im


if __name__ == "__main__":
    draw("--green" in sys.argv, "--scaffold" in sys.argv).save(sys.argv[1])
