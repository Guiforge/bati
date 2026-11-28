"""G8L-54: the castle wall's rank ladder, every stage side by side, day and night: the gatehouse and the rampart stretch
it draws at that stage, put together from the lit copies the map draws (content/village/generated/lit), on flat grass.

    python3 -I ladder.py <out.webp>

The stretch is the real one of level 12 near the gate: the gatehouse on its plot (17, 9) to (17, 11), the run_gy cells
(17, 12..15), the corner (17, 16) and the run_gx cells (13..16, 16) with the end at (13, 16); each image anchored on its
cell's front corner, ART_CELL_PX 384 (a cell is a 384 x 192 px diamond), drawn back to front. No ground, no shadow:
a ladder of the paintings, not a still.
"""
import json, pathlib, sys
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
LIT = ROOT / "content/village/generated/lit"
SQ = json.loads((ROOT / "content/village/map/square.json").read_text())["rampart"]
STAGES = ["rough", "solid", "grand", "legendary", "mythic"]
GATE_ANCHOR = {s: json.loads((ROOT / "content/village/buildings/castle_wall/building.json").read_text())["stages"][s]["anchor"]
               for s in STAGES}
CELLS = [((17, y), "run_gy") for y in range(12, 16)] + [((17, 16), "corner")] + \
        [((x, 16), "run_gx") for x in range(14, 17)] + [((13, 16), "end")]
GRASS = {"day": (78, 92, 58, 255), "night": (30, 36, 44, 255)}


def proj(gx, gy):
    return ((gx - gy) * 192, (gx + gy) * 96)


def stage_image(stage: str, light: str) -> Image.Image:
    side = "jour" if light == "day" else "nuit"
    stretch = SQ["stretches"][stage]
    items = [(18 + 12, proj(18, 12), LIT / "castle_wall" / f"{stage}.{side}.webp", GATE_ANCHOR[stage])]
    for (x, y), piece in CELLS:
        items.append((x + y + 2, proj(x + 1, y + 1), LIT / "rampart" / f"{stretch}_{piece}.{side}.webp", (256, 576)))
    x0, y0 = proj(13, 17)[0] - 400, proj(18, 9)[1] - 900
    x1, y1 = proj(18, 12)[0] + 500, proj(17, 17)[1] + 150
    out = Image.new("RGBA", (x1 - x0, y1 - y0), GRASS[light])
    for _, (fx, fy), f, (ax, ay) in sorted(items, key=lambda i: (i[0], i[1][0])):
        im = Image.open(f).convert("RGBA")
        out.alpha_composite(im, (fx - ax - x0, fy - ay - y0))
    return out


def main(dest: str) -> None:
    rows = []
    for light in ("day", "night"):
        cells = [stage_image(s, light) for s in STAGES]
        w, h = cells[0].size
        row = Image.new("RGB", (w * 5, h + 60), (16, 16, 18))
        for k, (s, c) in enumerate(zip(STAGES, cells)):
            row.paste(c.convert("RGB"), (k * w, 60))
            ImageDraw.Draw(row).text((k * w + 20, 12), f"{s} ({SQ['stretches'][s]} stretch), {light}", fill=(240, 235, 220),
                                     font=ImageFont.truetype("DejaVuSans.ttf", 36))
        rows.append(row)
    out = Image.new("RGB", (rows[0].width, sum(r.height for r in rows)))
    out.paste(rows[0], (0, 0))
    out.paste(rows[1], (0, rows[0].height))
    out = out.resize((out.width * 2 // 5, out.height * 2 // 5), Image.LANCZOS)
    out.save(dest, "WEBP", quality=88, method=6)


if __name__ == "__main__":
    main(sys.argv[1])
