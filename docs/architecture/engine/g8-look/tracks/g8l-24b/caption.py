"""G8L-24b: the caption line the app draws at the ritual's peak (components/village/engine/layers/Caption.tsx), drawn
the same way for `film --caption`: the inked parchment cartouche, Alegreya 700 at 16 dp, at 2 px per dp.

    python3 -I caption.py "<line>" <out.webp>

The film tool draws no text itself; this is the one picture it lays where the app's caption stands.
"""
import pathlib, sys
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parents[6]
FONT = ROOT / "node_modules/@expo-google-fonts/alegreya/700Bold/Alegreya_700Bold.ttf"
K = 2  # px per dp
INK, PARCHMENT, RULE = (0x0F, 0x15, 0x18), (0xD9, 0xCF, 0xBC), (0x58, 0x4A, 0x3E)  # isoInk, parchment, isoPierreChaudeSombre

text, out = sys.argv[1], pathlib.Path(sys.argv[2])
font = ImageFont.truetype(str(FONT), 16 * K)
x0, y0, x1, y1 = font.getbbox(text)
w = (x1 - x0) + 2 * (14 + 1 + 2) * K
h = 21 * K + 2 * (6 + 1 + 2) * K
im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.rounded_rectangle((0, 0, w - 1, h - 1), radius=5 * K, fill=INK)
d.rounded_rectangle((2 * K, 2 * K, w - 1 - 2 * K, h - 1 - 2 * K), radius=3 * K, fill=PARCHMENT, outline=RULE, width=K)
d.text((w / 2, h / 2), text, font=font, fill=INK, anchor="mm")
out.parent.mkdir(parents=True, exist_ok=True)
im.save(out, lossless=True)
print(out, w, h)
