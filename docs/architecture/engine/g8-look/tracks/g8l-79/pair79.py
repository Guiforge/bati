# pair79.py before.png after.png out.jpg [x0 y0 x1 y1]: G8L-79's before/after pair, side by side as a JPEG under 2 MB.
# The optional box is in fractions of the image (a heart or wall crop); the pair is scaled down until it fits.
import io
import sys

from PIL import Image

a, b, out = sys.argv[1:4]
f = [float(v) for v in sys.argv[4:8]] or [0, 0, 1, 1]
ims = []
for p in (a, b):
    im = Image.open(p).convert("RGB")
    w, h = im.size
    ims.append(im.crop((int(w * f[0]), int(h * f[1]), int(w * f[2]), int(h * f[3]))))
w, h = ims[0].width, max(i.height for i in ims)
pair = Image.new("RGB", (w * 2 + 12, h), (0, 0, 0))
pair.paste(ims[0], (0, 0))
pair.paste(ims[1].resize((w, ims[1].height * w // ims[1].width)), (w + 12, 0))
scale = 1.0
while True:
    im = pair if scale == 1 else pair.resize((int(pair.width * scale), int(pair.height * scale)))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=84)
    if buf.tell() < 1_900_000:
        open(out, "wb").write(buf.getvalue())
        print(out, im.size, buf.tell())
        break
    scale *= 0.85
