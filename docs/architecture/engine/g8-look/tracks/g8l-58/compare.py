"""G8L-58: a contact sheet of the candidates, one row per building: shipped rough, its candidates, shipped solid, its
candidates, shipped grand, the paintings on flat grass at one scale (no light, no yard).

    G8L58_BEFORE=<dir> python3 -I compare.py <out.jpg> <building>[:c,c] ...
"""
import os, pathlib, sys
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
B = ROOT / "content/village/buildings"
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-58"
SRC = pathlib.Path(os.environ.get("G8L58_BEFORE", B))  # the shipped column: a folder of the stages before G8L-58
CROP = (0, 250, 896, 1130)
S = 0.4


def tile(f: pathlib.Path, label: str, font) -> Image.Image:
    t = Image.new("RGB", (round(896 * S), round(880 * S) + 30), (78, 92, 58))
    ImageDraw.Draw(t).rectangle((0, 0, t.width, 30), fill=(16, 16, 18))
    ImageDraw.Draw(t).text((6, 4), label, fill=(240, 235, 220), font=font)
    if f.exists():
        im = Image.open(f).convert("RGBA").crop(CROP)
        im = im.resize((round(im.width * S), round(im.height * S)), Image.LANCZOS)
        t.paste(im, (0, 30), im)
    return t


def main() -> None:
    font = ImageFont.truetype("DejaVuSans.ttf", 18)
    rows = []
    for arg in sys.argv[2:]:
        b, _, cs = arg.partition(":")
        cs = [int(c) for c in cs.split(",")] if cs else [0, 1]
        tiles = []
        for s in ("rough", "solid"):
            tiles.append(tile(SRC / b / f"{s}.jour.webp", f"{b} {s} before", font))
            tiles += [tile(WORK / f"{b}_c{c}_{s}.webp", f"{s} c{c}", font) for c in cs]
        tiles.append(tile(SRC / b / "grand.jour.webp", "grand shipped", font))
        row = Image.new("RGB", (sum(t.width for t in tiles), tiles[0].height))
        x = 0
        for t in tiles:
            row.paste(t, (x, 0)); x += t.width
        rows.append(row)
    out = Image.new("RGB", (max(r.width for r in rows), sum(r.height for r in rows)), (16, 16, 18))
    y = 0
    for r in rows:
        out.paste(r, (0, y)); y += r.height
    out.save(sys.argv[1], quality=85)


if __name__ == "__main__":
    main()
