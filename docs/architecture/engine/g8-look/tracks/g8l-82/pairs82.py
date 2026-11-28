"""G8L-82: before/after pairs (left g8l/wave17, right this branch) from stills.sh's raw frames, and the crops.

    python3 -I pairs82.py <raw-dir> <out-dir>
"""
import pathlib, sys
from PIL import Image

RAW, OUT = map(pathlib.Path, sys.argv[1:3])
OUT.mkdir(parents=True, exist_ok=True)
H = 1560
# crops as fractions of the frame (x0, y0, x1, y1): the banners by the statue, the gate's tower, the fire bowl
CROPS = {
    "crop-banners-12-day": ("walk-12-day-keep", (0.12, 0.18, 0.62, 0.48)),
    "crop-gate-12-night": ("close-12-heart-night", (0.0, 0.40, 0.55, 0.72)),
    "crop-bowl-12-day": ("close-12-heart-day", (0.22, 0.26, 0.78, 0.48)),
    "crop-bowl-12-night": ("close-12-heart-night", (0.22, 0.26, 0.78, 0.48)),
    "crop-bowl-12-max-day": ("close-12-heart-max-day", (0.22, 0.26, 0.78, 0.48)),
    "crop-bowl-12-max-night": ("close-12-heart-max-night", (0.22, 0.26, 0.78, 0.48)),
    "crop-keep-roof-12-day": ("walk-12-day-keep", (0.30, 0.22, 0.70, 0.50)),
}


def pair(a: Image.Image, b: Image.Image, name: str, h: int = H) -> None:
    a = a.convert("RGB").resize((round(a.width * h / a.height), h), Image.LANCZOS)
    b = b.convert("RGB").resize((round(b.width * h / b.height), h), Image.LANCZOS)
    o = Image.new("RGB", (a.width + b.width + 12, h), (18, 16, 16))
    o.paste(a, (0, 0))
    o.paste(b, (a.width + 12, 0))
    q = 88
    while True:
        o.save(OUT / f"{name}.jpg", quality=q)
        if (OUT / f"{name}.jpg").stat().st_size < 2_000_000 or q < 60:
            break
        q -= 6


for f in sorted((RAW / "after").glob("*.png")):
    b = RAW / "before" / f.name
    if b.exists():
        pair(Image.open(b), Image.open(f), "vs-" + f.stem)
for name, (src, (x0, y0, x1, y1)) in CROPS.items():
    ims = []
    for side in ("before", "after"):
        im = Image.open(RAW / side / f"{src}.png")
        w, h = im.size
        ims.append(im.crop((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h))))
    pair(*ims, name, h=900)
print(sorted(p.name for p in OUT.glob("*.jpg")))
