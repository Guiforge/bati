"""G8L-68: the two keep candidates judged in the village at real size: each stage of c0 (applied) and c1 laid on the
wave 15 kit's still of its level (which has no keep) at the keep's pose (pose.json from pose.ts.txt), side by side,
and a crop round the keep. No light grade and no draw order: the bridge's parapet would hide a sliver of its foot.

    python3 -I candidates.py <kitdir> <pose.json> <outdir>
"""
import json, pathlib, sys
from PIL import Image, ImageDraw

kit, pose, out = pathlib.Path(sys.argv[1]), json.loads(pathlib.Path(sys.argv[2]).read_text()), pathlib.Path(sys.argv[3])
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-68"
rows = []
for n, s in ((10, "keep_hoard"), (11, "keep_tower"), (12, "keep")):
    p, v = pose[str(n)]["pose"], pose[str(n)]["view"]
    cells = []
    for c in (0, 1):
        still = Image.open(kit / f"level-{n}-day.jpg").convert("RGBA")
        k = still.width / v["w"]  # px a dp
        spr = Image.open(WORK / f"keep_c{c}_{s}.webp").convert("RGBA")
        spr = spr.resize((round(p["w"] * k), round(p["h"] * k)), Image.LANCZOS)
        x, y = round((p["x"] - v["x"]) * k), round((p["y"] - v["y"]) * k)
        still.alpha_composite(spr, (x, y))
        cx, cy = x + spr.width // 2, y + spr.height // 2
        crop = still.crop((cx - 170, cy - 200, cx + 170, cy + 140)).resize((680, 680), Image.LANCZOS)
        ImageDraw.Draw(crop).text((10, 10), f"level {n}  c{c}{' (applied)' if c == 0 else ''}", fill=(255, 255, 255))
        cells += [crop, still.convert("RGB").resize((340, round(still.height * 340 / still.width)), Image.LANCZOS).crop((0, 0, 340, 680))]
    rows.append(cells)
o = Image.new("RGB", (2 * (680 + 340) + 3 * 8, 3 * 688), (16, 16, 18))
for r, cells in enumerate(rows):
    x = 0
    for im in cells:
        o.paste(im.convert("RGB"), (x, r * 688))
        x += im.width + 8
o.save(out / "candidates-keep.jpg", quality=84)
