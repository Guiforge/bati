"""G8L-05b: before (the night at git HEAD) and after, at 200 %, around the lit openings (or the lower half of the sprite
when the stage has none). python3 -I sheet.py OUT [--base REV] building:stage ..."""
import io, pathlib, subprocess, sys
from PIL import Image, ImageDraw
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts/iso"), str(ROOT / "scripts/bld")]
import relight as R  # noqa: E402
args = sys.argv[1:]
out, rev = args.pop(0), "HEAD"
if args[0] == "--base":
    rev = args[1]; args = args[2:]
rows = []
for it in args:
    b, s = it.split(":")
    p = f"content/village/buildings/{b}/{s}.nuit.webp"
    old = Image.open(io.BytesIO(subprocess.run(["/usr/bin/git", "-C", str(ROOT), "show", f"{rev}:{p}"], capture_output=True, check=True).stdout)).convert("RGBA")
    new = Image.open(ROOT / p).convert("RGBA")
    _, pts = R.stade_de(ROOT / p)
    x0, y0, x1, y1 = new.getchannel("A").getbbox()
    if pts:
        xs, ys = [q[1] for q in pts], [q[2] for q in pts]
        box = (max(x0, min(xs) - 110), max(y0, min(ys) - 110), min(x1, max(xs) + 110), min(y1, max(ys) + 110))
    else:
        box = (x0, (y0 + y1) // 2, x1, y1)
    w, h = (box[2] - box[0]) * 2, (box[3] - box[1]) * 2
    row = Image.new("RGB", (w * 2 + 8, h + 16), (20, 22, 30))
    for k, im in enumerate((old, new)):
        t = im.crop(box).resize((w, h), Image.LANCZOS)
        row.paste(t, (k * (w + 8), 16), t)
    ImageDraw.Draw(row).text((2, 2), f"{it}  before | after  ({len(pts)} lit points)", fill="white")
    rows.append(row)
S = Image.new("RGB", (max(r.width for r in rows), sum(r.height for r in rows)), (20, 22, 30))
y = 0
for r in rows:
    S.paste(r, (0, y)); y += r.height
S.save(out, quality=85)  # OUT as .jpg: a 200 % sheet is 10 to 20 MB as PNG
