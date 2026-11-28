"""Cut sprites on grass with the plot diamond, side by side: python3 preview.py out.png a.webp ..."""
import sys
from PIL import Image, ImageDraw
out, *ins = sys.argv[1:]
s = Image.new("RGB", (448 * len(ins), 576))
for i, f in enumerate(ins):
    im = Image.open(f).convert("RGBA")
    bg = Image.new("RGBA", im.size, (78, 98, 52, 255))
    bg.alpha_composite(im)
    ImageDraw.Draw(bg).polygon([(64, 897), (448, 705), (832, 897), (448, 1089)], outline=(0, 255, 255))
    s.paste(bg.convert("RGB").resize((448, 576)), (i * 448, 0))
s.save(out)
