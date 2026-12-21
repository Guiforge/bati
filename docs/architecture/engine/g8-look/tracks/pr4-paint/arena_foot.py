"""PR4 item 4: the arena's foot at levels 9 to 12 showed a torn black edge, the dark dry-stone wall of a small
field patch in the day land paint, mostly under the arena's plate. The patch is covered by the same paint's own
lawn just below it (cloned 48 dp down, 10 dp left, feathered 6 px), no paint call. Night layers are unchanged:
the night shows no such edge. Reads the land paints at BASE, writes them in place. Run from the repo root."""
import io
import subprocess
from PIL import Image, ImageDraw, ImageFilter

BASE = "840732a1e"
BOX_X, BOX_Y, BOX_W = -638, -230, 1156  # the land paints' map dp box (ground-paint.json)
PATCH = [(-102, -150), (-80, -160), (0, -160), (36, -150), (34, -118), (-40, -112), (-95, -128)]  # map dp
DX, DY = -10, 48

for level in (9, 10, 11, 12):
    path = f"content/village/paint/ground/land-l{level:02d}.webp"
    land = Image.open(io.BytesIO(subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{path}"]))).convert("RGBA")
    w, h = land.size
    s = w / BOX_W
    m = Image.new("L", land.size, 0)
    ImageDraw.Draw(m).polygon([((x - BOX_X) * s, (y - BOX_Y) * s) for x, y in PATCH], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(6))
    dx, dy = int(DX * s), int(DY * s)
    src = Image.new("RGBA", land.size, (0, 0, 0, 0))
    src.paste(land.crop((dx, dy, w + dx, h + dy)), (0, 0))
    Image.composite(src, land, m).save(path, quality=90, method=6)
