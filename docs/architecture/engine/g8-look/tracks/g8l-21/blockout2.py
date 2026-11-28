"""G8L-21b: the capstone's second blockout, broader and taller, with its own paved square, light from the upper left.

    python3 -I blockout2.py <out.png> [--green] [--fondation]

Canvas 576 x 1024 at 4.5 px per dp (0.2223 dp per px, the piece scale). The canvas foot (the props' 212/220 line) is
the square's front corner. The square is a 100 dp diamond; on it three stone steps (72, 60, 48 dp), a 35 dp pedestal
36 dp tall, a cornice, and a 100 dp bronze hero raising a sword to 176 dp above the square's centre (the level 12
opening's top, wired at foot (1.25, -5.25) less the square's half depth). Two iron braziers on the side corners, two wine-red banners on iron poles at the back, lower than the figure so they frame it.
"""
import sys
from PIL import Image, ImageDraw

W, H = 576, 1024
K = 4.5
FOOT = (W / 2, H * 212 / 220)
SQ = 1.04  # the square's half size in cells: 100 dp wide
C = (FOOT[0], FOOT[1] - 24 * SQ * K)


def p(gx, gy, z=0.0):
    return (C[0] + (gx - gy) * 24 * K, C[1] + (gx + gy) * 12 * K - z * K)


def box(d, a, z0, h, top, left, right):
    d.polygon([p(-a, a, z0), p(a, a, z0), p(a, a, z0 + h), p(-a, a, z0 + h)], fill=left)
    d.polygon([p(a, a, z0), p(a, -a, z0), p(a, -a, z0 + h), p(a, a, z0 + h)], fill=right)
    d.polygon([p(-a, -a, z0 + h), p(a, -a, z0 + h), p(a, a, z0 + h), p(-a, a, z0 + h)], fill=top)


STONE = dict(top=(196, 182, 156, 255), left=(176, 160, 132, 255), right=(110, 96, 80, 255))
IRON = (48, 44, 42, 255)


def brazier(d, gx, gy, h=26):
    x, y = p(gx, gy)
    d.rectangle([x - 4, y - h * K, x + 4, y], fill=IRON)
    for dx in (-14, 14):
        d.line([(x, y - 10 * K), (x + dx, y)], fill=IRON, width=6)
    d.polygon([(x - 26, y - h * K - 6), (x + 26, y - h * K - 6), (x + 14, y - h * K + 14), (x - 14, y - h * K + 14)], fill=(64, 56, 50, 255))
    d.polygon([(x - 22, y - h * K - 6), (x - 6, y - h * K - 60), (x + 4, y - h * K - 30), (x + 12, y - h * K - 70), (x + 22, y - h * K - 6)], fill=(248, 140, 36, 255))


def lantern(d, gx, gy, h=34):
    x, y = p(gx, gy)
    d.rectangle([x - 4, y - h * K, x + 4, y], fill=IRON)
    d.rectangle([x - 12, y - (h + 9) * K, x + 12, y - h * K], fill=(70, 62, 50, 255))


def foundation(d) -> None:
    """Level 10: the lowest step and two open courses of the pedestal, cut blocks, a cart, lantern posts."""
    box(d, 0.75, 0, 5, **STONE)
    box(d, 0.42, 5, 10, **STONE)
    box(d, 0.3, 5, 10.5, top=(150, 140, 122, 255), left=(150, 140, 122, 255), right=(150, 140, 122, 255))  # its open core
    for gx, gy, a in ((0.55, 0.85, 0.12), (0.75, 0.62, 0.1), (-0.85, 0.5, 0.12), (0.2, -0.9, 0.1)):
        box(d, a, 0, 8, **STONE)
    x, y = p(0.35, 0.95)
    d.rectangle([x - 40, y - 34, x + 40, y - 14], fill=(122, 86, 52, 255))  # a cart
    lantern(d, -0.95, 0.95)
    lantern(d, 0.95, -0.95)


def draw(green: bool, stage: str = "grand") -> Image.Image:
    im = Image.new("RGBA", (W, H), (0, 180, 0, 255) if green else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([p(-SQ, -SQ), p(SQ, -SQ), p(SQ, SQ), p(-SQ, SQ)], fill=(150, 140, 122, 255))  # the paved square
    d.polygon([p(-0.5, 0.9), p(0.95, 0.9), p(0.95, -0.6), p(0.3, -0.7)], fill=(112, 104, 92, 255))  # contact shadow
    if stage == "fondation":
        foundation(d)
        return im
    for gx, gy in ((-0.95, -0.25), (-0.25, -0.95)):  # banners on iron poles at the back edges, lower than the figure
        x, y = p(gx, gy)
        d.rectangle([x - 3, y - 96 * K, x + 3, y], fill=IRON)
        d.rectangle([x - 30, y - 92 * K, x + 30, y - 92 * K + 8], fill=IRON)
        d.polygon([(x - 26, y - 90 * K), (x + 26, y - 90 * K), (x + 26, y - 40 * K), (x, y - 34 * K), (x - 26, y - 40 * K)], fill=(102, 26, 36, 255))
    box(d, 0.75, 0, 5, **STONE)
    box(d, 0.62, 5, 5, **STONE)
    box(d, 0.5, 10, 5, **STONE)
    box(d, 0.36, 15, 36, **STONE)
    box(d, 0.42, 51, 5, **STONE)
    brazier(d, -0.8, 0.8)
    brazier(d, 0.8, -0.8)
    bx, by = p(0, 0, 56)
    s = K
    bronze, dark, cloak = (122, 96, 62, 255), (82, 66, 46, 255), (96, 78, 54, 255)
    d.polygon([(bx - 10 * s, by), (bx - 4 * s, by - 42 * s), (bx + 4 * s, by - 42 * s), (bx + 10 * s, by)], fill=dark)  # legs
    d.polygon([(bx - 24 * s, by - 2 * s), (bx - 14 * s, by - 68 * s), (bx + 14 * s, by - 68 * s), (bx + 12 * s, by - 2 * s)], fill=cloak)  # cloak
    d.polygon([(bx - 12 * s, by - 38 * s), (bx - 13 * s, by - 72 * s), (bx + 13 * s, by - 72 * s), (bx + 12 * s, by - 38 * s)], fill=bronze)  # torso
    d.ellipse([bx - 7 * s, by - 86 * s, bx + 7 * s, by - 71 * s], fill=bronze)  # head
    d.polygon([(bx + 11 * s, by - 70 * s), (bx + 18 * s, by - 96 * s), (bx + 23 * s, by - 95 * s), (bx + 16 * s, by - 67 * s)], fill=bronze)  # raised arm
    d.polygon([(bx + 18 * s, by - 95 * s), (bx + 22 * s, by - 120 * s), (bx + 24 * s, by - 119 * s), (bx + 22 * s, by - 94 * s)], fill=(150, 146, 136, 255))  # sword
    d.ellipse([bx - 30 * s, by - 58 * s, bx - 12 * s, by - 34 * s], fill=(92, 74, 50, 255))  # shield
    return im


if __name__ == "__main__":
    draw("--green" in sys.argv, "fondation" if "--fondation" in sys.argv else "grand").save(sys.argv[1])
