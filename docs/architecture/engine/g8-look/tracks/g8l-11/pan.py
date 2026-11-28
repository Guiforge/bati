"""G8L-11: what the terrain shows when the camera is pushed to its pan limits, at the opening zoom and pinched out.

    uv run --no-project --with numpy --with pillow python pan.py <level> <out.png>
The terrain tiles of the level (layout.json variants) on the mount's floor colour, the day veil over both; the
village itself is not drawn (png renders it): this answers only "does painted land cover the view, and how does it end".
Frames: the four pan extremes at the opening zoom (useCamera clamps the centre to the middle half of the ground area),
and the whole view at the pinch floor (fitZoom of the ground area), outlined on one sheet.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[6]
L = json.loads((ROOT / "content/village/map/layout.json").read_text())
level, out = int(sys.argv[1]), sys.argv[2]
OPEN = {1: 1.0, 2: 1.0, 3: 0.736, 4: 0.571, 5: 0.552, 6: 0.552, 7: 0.549, 8: 0.549}.get(level, 0.523)  # engine frameScene
AREA = (412, 775)
G = (-638, -230, 1156, 748)
ZMIN = min(0.6, AREA[0] / G[2], AREA[1] / G[3])
S = 0.25  # px per dp of the sheet
X0, Y0, X1, Y1 = -1100, -2000, 1100, 2300
img = Image.new("RGB", (int((X1 - X0) * S), int((Y1 - Y0) * S)), (36, 58, 48))
for t in L["terrain"]:
    art = t["art"]
    for v in t.get("variants", []):
        if v["fromLevel"] <= level:
            art = v["art"]
    r = t["rect"]
    tile = Image.open(ROOT / f"assets/images/village/iso/sol/{art}.webp").convert("RGB").resize((round(r["w"] * S), round(r["h"] * S)))
    img.paste(tile, (round((r["x"] - X0) * S), round((r["y"] - Y0) * S)))
a = np.asarray(img, np.float32)
a = a * 0.7052 + np.array([242, 226, 180]) * 0.2948
img = Image.fromarray(a.astype(np.uint8))
d = ImageDraw.Draw(img)


def frame(x, y, z, colour):
    w, h = AREA[0] / z, AREA[1] / z
    # clampAxis: the centre stays within the span unless the view is wider than twice it
    d.rectangle([((x - w / 2) - X0) * S, ((y - h / 2) - Y0) * S, ((x + w / 2) - X0) * S, ((y + h / 2) - Y0) * S],
                outline=colour, width=3)


def centres(lo, span, view):
    """clampAxis's range for the centre: half the view stays on the span, or the whole span when the view is wider."""
    m = min(view / 2, span)
    return (lo + m - view / 2, lo + span - m + view / 2)


for z, colour in ((OPEN, (255, 220, 0)), (ZMIN, (255, 0, 255))):
    for x in centres(G[0] + G[2] / 4, G[2] / 2, AREA[0] / z):
        for y in centres(G[1] + G[3] / 4, G[3] / 2, AREA[1] / z):
            frame(x, y, z, colour)
img.save(out)
print({"open_zoom": OPEN, "zmin": round(ZMIN, 3)})
