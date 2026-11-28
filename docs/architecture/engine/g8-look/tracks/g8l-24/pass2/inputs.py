"""G8L-24 pass 2: the layouts Klein paints over (never shipped), into the art-loop cache.

    python3 -I inputs.py

- scaffold_{s,m,l}.layout.png: a flat grey block on a ground diamond, on chroma green, in the three size classes
  (s tall, for 1x1; m for 2x2, 1x2, 2x3; l wide, for 3x3). The block is the body the canvas must hide.
- style.png: the forge's grand painting on the same green, the world's hand and light.
- dust.layout.png: four soft grey blobs on green, the puffs of the sheet.
- burst.layout.png: a soft pale blob on near-black, the light of the reveal.
"""
import pathlib, sys
from PIL import Image, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso")]
import isolib as L  # noqa: E402

OUT = L.WORK / "g8l-24"
GREEN = (0, 255, 0)
SIZE = (752, 752)  # Klein's first tier (768 x 768) with a margin, a multiple of 16

# class: (diamond width as a fraction of the image, block height over diamond width)
CLASSES = {"s": (0.42, 1.55), "m": (0.62, 0.95), "l": (0.80, 0.62)}


def block(cls: str) -> Image.Image:
    im = Image.new("RGB", SIZE, GREEN)
    d = ImageDraw.Draw(im)
    fw, k = CLASSES[cls]
    w = SIZE[0] * fw
    h = w * k
    cx, base = SIZE[0] / 2, SIZE[1] * 0.86
    left, front, right, back = (cx - w / 2, base - w / 4), (cx, base), (cx + w / 2, base - w / 4), (cx, base - w / 2)
    # ground diamond a little wider than the block: the scaffold stands on it
    g = 1.18
    d.polygon([(cx - w * g / 2, base - w / 4), (cx, base + w * (g - 1) / 4), (cx + w * g / 2, base - w / 4),
               (cx, base - w * g / 2 + w * (g - 1) / 4)], fill=(120, 100, 75))
    lift = lambda p: (p[0], p[1] - h)
    d.polygon([left, front, lift(front), lift(left)], fill=(150, 150, 150))
    d.polygon([front, right, lift(right), lift(front)], fill=(105, 105, 105))
    d.polygon([lift(left), lift(front), lift(right), lift(back)], fill=(190, 190, 190))
    return im


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for c in CLASSES:
        block(c).save(OUT / f"scaffold_{c}.layout.png")
    body = Image.open(ROOT / "content/village/buildings/forge/grand.jour.webp").convert("RGBA")
    body.thumbnail((560, 560))
    style = Image.new("RGB", SIZE, GREEN)
    style.paste(body, ((SIZE[0] - body.width) // 2, SIZE[1] - body.height - 40), body)
    style.save(OUT / "style.png")
    dust = Image.new("RGB", SIZE, GREEN)
    d = ImageDraw.Draw(dust)
    for i in range(4):
        x, y = (i % 2) * 376 + 188, (i // 2) * 376 + 200
        d.ellipse([x - 140, y - 90, x + 140, y + 110], fill=(140, 125, 105))
    dust.save(OUT / "dust.layout.png")
    burst = Image.new("RGB", SIZE, (8, 8, 10))
    ImageDraw.Draw(burst).ellipse([176, 176, 576, 576], fill=(200, 170, 110))
    burst.filter(ImageFilter.GaussianBlur(90)).save(OUT / "burst.layout.png")
    print(OUT)


if __name__ == "__main__":
    main()
