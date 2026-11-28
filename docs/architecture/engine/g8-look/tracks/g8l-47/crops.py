"""G8L-47: 3x crops (nearest) of one road corner, one stretch of stream and one rim-to-fields joint, before and after,
from the land-alone stills at level 6 by day (`<before|after>-terrain-level-06-day.png`, nothing standing on it), and the land-alone sheets
`terrain-level-NN-<light>.png` (before | after side by side, labelled).

    uv run --no-project --with pillow python -I crops.py <x,y road> <x,y stream> <x,y joint>   # still px, crop centres
"""
import pathlib, sys

from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
S = 90  # crop side in still px, 270 after x3


def crop(p, n, xy):
    im = Image.open(HERE / f"{p}-terrain-level-{n:02d}-day.png").convert("RGB")
    x, y = xy
    return im.crop((x - S // 2, y - S // 2, x + S // 2, y + S // 2)).resize((3 * S, 3 * S), Image.NEAREST)


def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 8 * len(text) + 8, 18), fill=(20, 20, 26))
    d.text((4, 3), text, fill=(240, 220, 170))
    return im


def main():
    spots = [tuple(map(int, a.split(","))) for a in sys.argv[1:4]]
    names = ["road corner", "stream", "rim to fields"]
    sheet = Image.new("RGB", (2 * 3 * S + 10, 3 * 3 * S + 20), (20, 20, 26))
    for i, (xy, nm) in enumerate(zip(spots, names)):
        for j, p in enumerate(("before", "after")):
            sheet.paste(label(crop(p, 6, xy), f"{nm}, {p}, x3"), (j * (3 * S + 10), i * (3 * S + 10)))
    sheet.save(HERE / "crops-level-06-x3.png")
    for n in (1, 3, 6, 9, 12):
        for light in ("day", "night"):
            a = Image.open(HERE / f"before-terrain-level-{n:02d}-{light}.png").convert("RGB")
            b = Image.open(HERE / f"after-terrain-level-{n:02d}-{light}.png").convert("RGB")
            s = Image.new("RGB", (a.width + b.width + 10, max(a.height, b.height)), (20, 20, 26))
            s.paste(label(a, f"level {n} {light}, before (round 3)"), (0, 0))
            s.paste(label(b, f"level {n} {light}, after (G8L-47)"), (a.width + 10, 0))
            s.save(HERE / f"terrain-level-{n:02d}-{light}.png")


if __name__ == "__main__":
    main()
