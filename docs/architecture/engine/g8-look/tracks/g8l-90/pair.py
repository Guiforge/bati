#!/usr/bin/env python3
"""G8L-90 pairs: before (left, wave 19) and after (right) side by side as JPEG under 2 MB; the strips as one row each."""
import io, sys
from pathlib import Path
from PIL import Image

before, after, out = (Path(a) for a in sys.argv[1:4])
out.mkdir(parents=True, exist_ok=True)

def save(im, path):
    q = 88
    while True:
        buf = io.BytesIO(); im.save(buf, "JPEG", quality=q)
        if buf.tell() < 2_000_000 or q < 50: break
        q -= 6
    path.write_bytes(buf.getvalue())

def fit(im, h):
    return im.convert("RGB").resize((round(im.width * h / im.height), h), Image.LANCZOS)

H = 1600
for a in sorted(after.glob("*.png")):
    if a.stem.startswith("strip-"): continue
    b = before / a.name
    ims = [fit(Image.open(p), H) for p in ([b] if b.exists() else []) + [a]]
    row = Image.new("RGB", (sum(i.width for i in ims) + 16 * (len(ims) - 1), H), (12, 12, 14))
    x = 0
    for i in ims: row.paste(i, (x, 0)); x += i.width + 16
    save(row, out / f"vs-{a.stem}.jpg")
for side, d in (("before", before), ("after", after)):
    ims = [fit(Image.open(p), H) for p in sorted(d.glob("strip-*.png"))]
    row = Image.new("RGB", (sum(i.width for i in ims) + 16 * (len(ims) - 1), H), (12, 12, 14))
    x = 0
    for i in ims: row.paste(i, (x, 0)); x += i.width + 16
    save(row, out / f"strip-12-hero-day-{side}.jpg")
