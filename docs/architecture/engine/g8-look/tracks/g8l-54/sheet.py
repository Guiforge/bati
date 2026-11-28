"""G8L-54: one contact sheet per repaint for the owner (shipped before, every candidate, the pick marked), JPEG q85.

    python3 -I sheet.py

Top row: the paintings on a grass-coloured ground. Bottom row: the village previews made by preview.py (candidate swapped
into the level still, not toned by the one light) where they exist. The candidates stay in ~/.cache/bati-art-loop/iso/g8l-54.
"""
import pathlib, subprocess
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-54"
GROUND = (78, 92, 58, 255)


def font(n):
    try:
        return ImageFont.truetype("DejaVuSans.ttf", n)
    except OSError:
        return ImageFont.load_default()


def shipped(rel: str) -> Image.Image:
    """The file as committed before G8L-54 (HEAD of g8l/50-one-land)."""
    data = subprocess.run(["/usr/bin/git", "show", f"559c0737c:{rel}"], cwd=ROOT, check=True, capture_output=True).stdout
    tmp = WORK / ("before_" + rel.replace("/", "_"))
    tmp.write_bytes(data)
    return Image.open(tmp).convert("RGBA")


def on_ground(ims: list[Image.Image], cols: int) -> Image.Image:
    w, h = ims[0].size
    out = Image.new("RGBA", (w * cols, h * ((len(ims) + cols - 1) // cols)), GROUND)
    for k, im in enumerate(ims):
        out.alpha_composite(im, ((k % cols) * w, (k // cols) * h))
    return out


def cell(label: str, im: Image.Image, width: int) -> Image.Image:
    im = im.convert("RGB")
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    out = Image.new("RGB", (width, im.height + 34), (24, 24, 28))
    out.paste(im, (0, 34))
    ImageDraw.Draw(out).text((8, 6), label, fill=(235, 230, 215), font=font(20))
    return out


def sheet(name: str, title: str, cells: list[tuple[str, Image.Image]], previews: list[tuple[str, Image.Image]], width=560):
    rows = [[cell(l, i, width) for l, i in cells]]
    if previews:
        rows.append([cell(l, i, width) for l, i in previews])
    W = max(sum(c.width for c in r) for r in rows)
    H = sum(max(c.height for c in r) for r in rows) + 44
    out = Image.new("RGB", (W, H), (16, 16, 18))
    ImageDraw.Draw(out).text((10, 10), title, fill=(255, 255, 255), font=font(24))
    y = 44
    for r in rows:
        x = 0
        for c in r:
            out.paste(c, (x, y))
            x += c.width
        y += max(c.height for c in r)
    out.save(HERE / f"{name}.jpg", "JPEG", quality=85)


def crop(f: str, box) -> Image.Image:
    return Image.open(WORK / f).convert("RGB").crop(box)


N = ["corner", "end", "end_mgx", "end_pgy", "run_gx", "run_gy"]
L12 = (0, 1650, 1400, 2450)
if __name__ == "__main__":
    before = on_ground([shipped(f"assets/images/village/iso/rempart/solid_{n}.webp") for n in N], 3)
    sheet("wall-solid", "G8L-54 rampart, solid stretch (solid and grand ranks): shipped, c0, c1 (picked)",
          [("shipped", before)] + [(f"c{c}" + (" PICK" if c == 1 else ""),
                                     on_ground([Image.open(WORK / f"wall_solid_c{c}_{n}.webp").convert("RGBA") for n in N], 3)) for c in (0, 1)],
          [("level 12 shipped", Image.open("/tmp/bati-g8l-50/tmp/l12x3-before.png").convert("RGB").crop(L12))
           if pathlib.Path("/tmp/bati-g8l-50/tmp/l12x3-before.png").exists() else ("level 12 c0", crop("prev_solid_c0_l12.png", L12))]
          + [(f"level 12, c{c}", crop(f"prev_solid_c{c}_l12.png", L12)) for c in (0, 1)])
    sheet("wall-high", "G8L-54 rampart, new high stretch (legendary and mythic ranks): c0 (picked), c1",
          [(f"c{c}" + (" PICK" if c == 0 else ""),
            on_ground([Image.open(WORK / f"wall_high_c{c}_{n}.webp").convert("RGBA") for n in N], 3)) for c in (0, 1)],
          [(f"level 9, c{c}", crop(f"prev_high_c{c}_l9.png", (0, 1500, 1768, 2500))) for c in (0, 1)])
    gb = [shipped(f"content/village/buildings/castle_wall/{s}.jour.webp") for s in ("grand", "legendary", "mythic")]
    sheet("gatehouse", "G8L-54 castle wall gatehouse, grand / legendary / mythic: shipped, c0, c1 (picked)",
          [("shipped", on_ground(gb, 3))] + [(f"c{c}" + (" PICK" if c == 1 else ""), on_ground(
              [Image.open(WORK / f"gate_c{c}_{s}.webp").convert("RGBA") for s in ("grand", "legendary", "mythic")], 3)) for c in (0, 1)],
          [(f"level 12, c{c} (old wall lit copies)", crop(f"prev_gate_c{c}_l12.png", (400, 1500, 1767, 2450))) for c in (0, 1)], 700)
    sheet("plank-bridge", "G8L-54 plank bridge piece (eau_canal_pont): shipped, c0 (picked), c1",
          [("shipped", on_ground([shipped("assets/images/village/iso/pieces/eau_canal_pont.jour.webp")], 1))]
          + [(f"c{c}" + (" PICK" if c == 0 else ""), on_ground([Image.open(WORK / f"plank_c{c}.cut.webp").convert("RGBA")], 1)) for c in (0, 1)],
          [(f"level 1, c{c}", crop(f"prev_plank_c{c}_l1.png", (300, 120, 842, 520))) for c in (0, 1)], 420)
    sheet("high-road", "G8L-54 high road mythic (arched bridge with falls): shipped, c0, c1 (picked)",
          [("shipped", on_ground([shipped("content/village/buildings/high_road/mythic.jour.webp")], 1))]
          + [(f"c{c}" + (" PICK" if c == 1 else ""), on_ground([Image.open(WORK / f"high_road_c{c}.cut.webp").convert("RGBA")], 1)) for c in (0, 1)],
          [(f"level 12, c{c} (old wall lit copies)", crop(f"prev_hr_c{c}_l12.png", (300, 1700, 1300, 2450))) for c in (0, 1)], 500)
