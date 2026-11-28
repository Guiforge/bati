# G8L-83: pair83.py LEFT RIGHT OUT [crop x0 y0 x1 y1 as fractions]: before (left) and after (right) side by side, both
# at the left's height, JPEG under 2 MB.
import sys
from PIL import Image
a, b = Image.open(sys.argv[1]).convert("RGB"), Image.open(sys.argv[2]).convert("RGB")
if len(sys.argv) > 4:
    f = [float(v) for v in sys.argv[4:8]]
    a = a.crop([int(f[i] * a.size[i % 2]) for i in range(4)])
    b = b.crop([int(f[i] * b.size[i % 2]) for i in range(4)])
h = min(a.height, b.height, 1800)
a = a.resize((round(a.width * h / a.height), h), Image.LANCZOS)
b = b.resize((round(b.width * h / b.height), h), Image.LANCZOS)
out = Image.new("RGB", (a.width + b.width + 12, h), (12, 12, 16))
out.paste(a, (0, 0)); out.paste(b, (a.width + 12, 0))
q = 88
while True:
    out.save(sys.argv[3], quality=q)
    import os
    if os.path.getsize(sys.argv[3]) < 2_000_000 or q < 50: break
    q -= 6
