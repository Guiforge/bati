"""G8L-67: candidates contact sheet for the owner: per building, the shipped stage below, the shipped stage(s)
repainted (as on a62b951f7), then each candidate's cut (c0 applied), all on one green ground at the same scale.

    python3 -I sheet.py <out.jpg> [building ...]
"""
import pathlib, sys
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import nw  # noqa: E402

out, *bs = sys.argv[1:]
bs = bs or list(nw.PLAN)
cw, ch = 280, 360
rows = []
for b in bs:
    stages, ref = nw.PLAN[b]
    cells = [(f"{ref} (stays)", nw.B / b / f"{ref}.jour.webp")]
    cells += [(f"{s} before", nw.WORK / f"before_{b}_{s}.webp") for s in stages]  # saved from a62b951f7
    for c in (0, 1):
        cells += [(f"{s} c{c}", nw.WORK / f"{b}_c{c}_{s}.webp") for s in stages if (nw.WORK / f"{b}_c{c}_{s}.webp").exists()]
    rows.append((b, cells))
o = Image.new("RGB", (cw * max(len(c) for _, c in rows), ch * len(rows)), (88, 104, 74))
d = ImageDraw.Draw(o)
for i, (b, cells) in enumerate(rows):
    for j, (label, f) in enumerate(cells):
        im = Image.open(f).convert("RGBA").resize((cw, ch), Image.LANCZOS)
        o.paste(im, (j * cw, i * ch), im)
        d.text((j * cw + 6, i * ch + 6), f"{b} {label}", fill=(255, 255, 255))
o.save(out, quality=86)
