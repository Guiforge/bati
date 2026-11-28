"""G8L-43: the stream read as water at every level, not a grey band (defect 9). Recolours G8L-36's painted stream.webp
in place, inside the engine's own stream paints (stream-mask.ts: 0 outer bank, 1 inner bank, 2 water, 3 foam core):
the water's brush strokes kept as its texture, its colour moved to a slate teal that deepens away from the banks, the
light strokes turned to sky reflections, a dark wet edge where it meets the bank, and the banks themselves darkened to
wet earth. Colours are given as seen by day and stored pre-compensated for the day veil (ground-paint.md).

    uv run --no-project --with numpy --with pillow --with scipy python -I stream.py <masks dir> <original stream.webp> <out>
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

CREAM = np.array([242, 226, 180.0])
seen_to_stored = lambda c: (np.asarray(c, float) - 0.2948 * CREAM) / 0.7052
EDGE = seen_to_stored([68, 72, 70])     # wet shadow under the bank
DEEP = seen_to_stored([74, 84, 84])   # slate water, darker than the paths (round 2)
SKY = seen_to_stored([112, 120, 116])   # reflected sky on ripples
WET = np.array([0.62, 0.6, 0.62])       # inner bank: wet earth, a multiply
DAMP = np.array([0.84, 0.83, 0.86])     # outer bank


def main(masks: str, src: str, out: str) -> None:
    a = np.asarray(Image.open(src).convert("RGB"), float)
    m = [np.asarray(Image.open(f"{masks}/stream-12-{i}.pgm")) > 0 for i in range(4)]
    water = m[2] | m[3]
    inner = m[1] & ~water
    outer = m[0] & ~m[1] & ~water
    lum = a @ [0.299, 0.587, 0.114]
    d = nd.distance_transform_edt(water)
    half = np.maximum(nd.maximum_filter(d, size=15), 1)
    t = np.clip(d / (0.7 * half), 0, 1)
    t = t * t * (3 - 2 * t)
    base = EDGE * (1 - t[..., None]) + DEEP * t[..., None]
    hp = lum - nd.gaussian_filter(lum, 3)
    lit = np.clip((hp - 6) / 30, 0, 1) * t  # the light strokes, never on the dark edge
    col = base + hp[..., None] * 0.35
    col = col * (1 - lit[..., None]) + SKY * lit[..., None]
    o = a.copy()
    o[water] = col[water]
    o[inner] = a[inner] * WET
    o[outer] = a[outer] * DAMP
    Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).save(out, "WEBP", quality=90, method=6)


if __name__ == "__main__":
    main(*sys.argv[1:4])
