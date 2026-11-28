"""G8L-58: a ladder sheet, one row per building (rough, solid, grand rendered alone by alone.sh), at the size the
engine draws them, on flat grass; optional second set beside (before | after).

    python3 -I sheet.py <out.jpg> <dir> [dir2] [--light day|night] [--only b1,b2] [--cols 2]
"""
import argparse, pathlib
from PIL import Image, ImageDraw, ImageFont

ALL = "campfire heroes_hall tent training_dummy well archery_range forge fountain armory farm quarry windmill wizard_tower".split()
STAGES = ["rough", "solid", "grand"]
GRASS = {"day": (78, 92, 58), "night": (30, 36, 44)}


def main() -> None:
    a = argparse.ArgumentParser()
    a.add_argument("out"); a.add_argument("dirs", nargs="+")
    a.add_argument("--light", default="day"); a.add_argument("--only", default=""); a.add_argument("--cols", type=int, default=2)
    o = a.parse_args()
    names = o.only.split(",") if o.only else ALL
    font = ImageFont.truetype("DejaVuSans.ttf", 26)
    cells = {}
    for b in names:
        for d in o.dirs:
            for s in STAGES:
                f = pathlib.Path(d) / f"{b}-{s}-{o.light}.png"
                cells[b, d, s] = Image.open(f).convert("RGBA") if f.exists() else None
    cw = max(c.width for c in cells.values() if c); ch = max(c.height for c in cells.values() if c)
    row_w = cw * 3 * len(o.dirs) + 20 * (len(o.dirs) - 1)
    rows = (len(names) + o.cols - 1) // o.cols
    sheet = Image.new("RGB", (row_w * o.cols + 30 * (o.cols - 1), rows * (ch + 40)), (16, 16, 18))
    dr = ImageDraw.Draw(sheet)
    for i, b in enumerate(names):
        x0, y0 = (i % o.cols) * (row_w + 30), (i // o.cols) * (ch + 40)
        for k, d in enumerate(o.dirs):
            for j, s in enumerate(STAGES):
                x = x0 + k * (cw * 3 + 20) + j * cw
                sheet.paste(GRASS[o.light], (x + 2, y0 + 40, x + cw - 2, y0 + 40 + ch))
                c = cells[b, d, s]
                if c:
                    sheet.paste(c, (x + (cw - c.width) // 2, y0 + 40 + ch - c.height), c)
                dr.text((x + 6, y0 + 8), f"{b} {s}" + (f" ({pathlib.Path(d).name})" if len(o.dirs) > 1 else ""),
                        fill=(240, 235, 220), font=font)
    sheet.save(o.out, quality=85)


if __name__ == "__main__":
    main()
