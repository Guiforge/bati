"""G8L-46 test 1 sheets: terrain-level-NN.png, one a level.

Row 1: the land alone at real phone size (581 px wide, the width of the 1x stills): Klein's round 3, then each OpenAI
candidate registered back on it (land46.py measure writes l<NN>_c<c>.reg.png). Row 2: the same with the buildings on:
the full app still (same frame, level N day, --state max) where it differs from the land-alone still is laid over the
candidate; a differing pixel that is only a darkening of the ground (a shadow, a veil: the three channel ratios agree)
darkens the candidate by the same ratio instead of bringing Klein's ground back. Row 3: crops at 3 times of the same
road corner and the same stretch of stream, cut from the 2x stills. Row 2 is its own file,
terrain-level-NN-buildings.png (the 2 MB per file limit).

    uv run --no-project --with numpy --with pillow --with scipy python -I landsheet.py <level>
"""
import json, pathlib, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import land46 as L  # noqa: E402

PHONE_W = 581
BG = (24, 24, 28)
# crop centres as fractions of the map box (x, y): a road corner and a stretch of stream, read on the stills
CROPS = {12: {"road corner": (0.19, 0.415), "stream": (0.55, 0.36)},
         6: {"road corner": (0.74, 0.46), "stream": (0.52, 0.30)},
         1: {"road corner": (0.55, 0.50), "stream": (0.45, 0.18)}}
CROP_PHONE = 90  # px of the phone-size picture, shown at 3x


def font(n):
    try:
        return ImageFont.truetype("DejaVuSans.ttf", n)
    except OSError:
        return ImageFont.load_default()


def with_buildings(level, ground):
    """`ground` (the map box at 2x, RGB array) under the objects of the full still."""
    w, h = L.wh(level)
    full = np.asarray(Image.open(L.STILLS / f"level-{level:02d}-day-max-x2.png").convert("RGB"), float)[:h, :w]
    land = np.asarray(L.terrain(level), float)
    diff = np.abs(full - land).max(-1) > 6
    ratio = (full + 1) / (land + 1)
    shade = (ratio.max(-1) < 1.03) & (ratio.std(-1) < 0.06)
    obj = nd.binary_dilation(diff & ~shade, iterations=1)
    out = np.where(diff[..., None] & shade[..., None], ground * ratio.mean(-1, keepdims=True), ground)
    alpha = nd.gaussian_filter(obj.astype(float), 0.7)[..., None]
    return np.clip(out * (1 - alpha) + full * alpha, 0, 255).astype(np.uint8)


def label(img, text):
    out = Image.new("RGB", (img.width, img.height + 30), BG)
    out.paste(img, (0, 30))
    ImageDraw.Draw(out).text((4, 6), text, fill=(240, 240, 240), font=font(16))
    return out


def row(cells):
    w = sum(c.width + 12 for c in cells)
    out = Image.new("RGB", (w, max(c.height for c in cells)), BG)
    x = 0
    for c in cells:
        out.paste(c, (x, 0))
        x += c.width + 12
    return out


def main(level):
    w, h = L.wh(level)
    phone = (PHONE_W, round(PHONE_W * h / w))
    m = json.loads((HERE / "measures.json").read_text())[f"level-{level:02d}"]
    names = ["klein"] + sorted(k for k in m if k != "klein")
    grounds = {"klein": np.asarray(L.terrain(level))}
    for c in names[1:]:
        grounds[c] = np.asarray(Image.open(L.WORK / f"l{level:02d}_c{c}.reg.png").convert("RGB"))
    led = {json.loads(l)["out"]: json.loads(l) for l in (HERE / "ledger.jsonl").read_text().splitlines()}

    def title(c):
        if c == "klein":
            return "Klein round 3 (FLUX)"
        e, mm = led[f"l{level:02d}_c{c}.png"], m[c]
        return (f"OpenAI c{c} (complexity {e['complexity']}), drift {mm['centre_drift_dp_median']}/"
                f"{mm['centre_drift_dp_p90']} dp, out of band {mm['outside_band_share']:.0%}")

    r1 = row([label(Image.fromarray(grounds[c]).resize(phone, Image.LANCZOS), title(c)) for c in names])
    r2 = row([label(Image.fromarray(with_buildings(level, grounds[c].astype(float))).resize(phone, Image.LANCZOS),
                    ("Klein" if c == "klein" else f"OpenAI c{c}") + ", buildings on") for c in names])
    crops = []
    s = w / PHONE_W
    for name, (fx, fy) in CROPS[level].items():
        cells = []
        for c in names:
            x0, y0 = fx * w - CROP_PHONE * s / 2, fy * h - CROP_PHONE * s / 2
            box = tuple(round(v) for v in (x0, y0, x0 + CROP_PHONE * s, y0 + CROP_PHONE * s))
            cells.append(label(Image.fromarray(grounds[c]).crop(box).resize((3 * CROP_PHONE,) * 2, Image.LANCZOS),
                               f"{name}, {'Klein' if c == 'klein' else 'c' + c}, x3"))
        crops.append(row(cells))
    title = f"G8L-46 level {level} day: Klein's round 3 land vs OpenAI gpt-image-2.6-sunburst"
    save([r1, row(crops)], title + " (drift = road centre lines vs Klein's, median/p90 in map dp)",
         HERE / f"terrain-level-{level:02d}.png")
    # its own file: the two rows in one went over the repository's 2 MB per file
    save([r2], title + ", the buildings on (the full still's objects over each ground)",
         HERE / f"terrain-level-{level:02d}-buildings.png")


def save(rows, title, out):
    sheet = Image.new("RGB", (max(r.width for r in rows), sum(r.height + 16 for r in rows) + 44), BG)
    ImageDraw.Draw(sheet).text((6, 10), title, fill=(250, 220, 120), font=font(20))
    y = 44
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height + 16
    quantize(sheet, out)


def quantize(sheet, out):
    """256 colours through libimagequant, which only the system Pillow has (the uv wheel does not)."""
    tmp = L.WORK / "sheet.tmp.png"
    sheet.save(tmp)
    subprocess.run(["/usr/bin/python3", "-I", "-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).quantize("
                    "256, method=Image.Quantize.LIBIMAGEQUANT, dither=Image.Dither.FLOYDSTEINBERG).save(sys.argv[2], "
                    "optimize=True)", str(tmp), str(out)], check=True)
    tmp.unlink()
    print(out.name, sheet.size, out.stat().st_size)

if __name__ == "__main__":
    main(int(sys.argv[1]))
