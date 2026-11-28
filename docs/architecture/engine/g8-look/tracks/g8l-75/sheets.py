"""G8L-75: the proof sheets from stills.sh's PNGs and the lit art.

    python3 -I sheets.py ladder <before_dir> <out.jpg>   # keep and monument stages at their shipped dp size, day and night,
                                                         # before (the kit16 lit art) above after (generated/lit)
    python3 -I sheets.py stills <png_dir> <out_dir>      # every PNG to JPEG q85, the six player days as one strip (360 px each)
    python3 -I sheets.py crop <png_dir> <out.jpg> x0 y0 x1 y1  # level 10 11 12 day, the same box (fractions of the still) side by side
"""
import pathlib, sys
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[6]
LIT = ROOT / "content/village/generated/lit"
PX = 2.4  # sheet px per dp
GREY = (74, 78, 74)


def _cell(path: pathlib.Path, scale: float) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    k = PX * scale / 8
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def ladder(before: str, out: str) -> None:
    b = pathlib.Path(before)
    keep_old = [None, None] + [b / f"{s}.{{}}.webp" for s in ("keep_hoard", "keep_tower", "keep")]
    keep_new = [LIT / f"keep/{s}.{{}}.webp" for s in ("keep_base", "keep_roofed", "keep_full", "keep_hoard", "keep")]
    mons = ("monument_fondation", "monument_chantier", "monument")
    rows = [("before day", keep_old, [b / f"{s}.{{}}.webp" for s in mons], 1.24, "jour"),
            ("before night", keep_old, [b / f"{s}.{{}}.webp" for s in mons], 1.24, "nuit"),
            ("after day", keep_new, [LIT / f"monument/{s}.{{}}.webp" for s in mons], 1.36, "jour"),
            ("after night", keep_new, [LIT / f"monument/{s}.{{}}.webp" for s in mons], 1.36, "nuit")]
    cw, ch = round(576 * PX * 1.9563 / 8 * 0.9), round(172 * PX)
    o = Image.new("RGBA", (cw * 8 + 20, (ch + 24) * len(rows)), GREY + (255,))
    d = ImageDraw.Draw(o)
    heads = ["7", "9", "10", "11", "12", "mon 10", "mon 11", "mon 12"]
    for j, (name, keeps, monu, ks, light) in enumerate(rows):
        y0 = j * (ch + 24)
        d.text((6, y0 + 4), name, fill=(235, 230, 215, 255))
        for i, p in enumerate(keeps + monu):
            d.text((i * cw + 20 + cw // 2 - 10, y0 + 4), heads[i], fill=(235, 230, 215, 255))
            if p is None:
                continue
            c = _cell(pathlib.Path(str(p).format(light)), ks if i < 5 else 1.9563)
            c = c.crop(c.getchannel("A").getbbox())  # every painted box on the row's floor, true dp size
            o.alpha_composite(c, (i * cw + 20 + (cw - c.width) // 2, y0 + 24 + ch - c.height))
    o.convert("RGB").save(out, quality=86)


def stills(src: str, dst: str) -> None:
    s, t = pathlib.Path(src), pathlib.Path(dst)
    t.mkdir(parents=True, exist_ok=True)
    for p in sorted(s.glob("*.png")):
        Image.open(p).convert("RGB").save(t / (p.stem + ".jpg"), quality=85)
    days = [Image.open(s / f"player-{n:02d}-day.png").convert("RGB") for n in range(7, 13)]
    days = [im.resize((360, round(360 * im.height / im.width)), Image.LANCZOS) for im in days]
    o = Image.new("RGB", (360 * 6 + 8 * 5, days[0].height), (0, 0, 0))
    for i, im in enumerate(days):
        o.paste(im, (i * 368, 0))
    o.save(t / "strip-player-day.jpg", quality=86)


def crop(src: str, out: str, *box: str) -> None:
    x0, y0, x1, y1 = map(float, box)
    ims = []
    for n in (10, 11, 12):
        im = Image.open(pathlib.Path(src) / f"level-{n}-day.png").convert("RGB")
        ims.append(im.crop((round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height))))
    o = Image.new("RGB", (sum(i.width for i in ims) + 16 * 2, ims[0].height))
    x = 0
    for im in ims:
        o.paste(im, (x, 0))
        x += im.width + 16
    o.save(out, quality=88)


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"ladder": ladder, "stills": stills, "crop": crop}[cmd](*rest)
