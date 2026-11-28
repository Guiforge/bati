"""Contact sheet of raw Klein outputs (magenta) with the plot diamond drawn: python3 sheet.py out.png in.png ..."""
import sys
from PIL import Image, ImageDraw
out, *ins = sys.argv[1:]
s = Image.new("RGB", (448 * len(ins), 576))
d = ImageDraw.Draw(s)
for i, f in enumerate(ins):
    s.paste(Image.open(f).convert("RGB").resize((448, 576)), (i * 448, 0))
    d.polygon([(i * 448 + 32, 448), (i * 448 + 224, 352), (i * 448 + 416, 448), (i * 448 + 224, 544)], outline=(0, 255, 255))
s.save(out)
