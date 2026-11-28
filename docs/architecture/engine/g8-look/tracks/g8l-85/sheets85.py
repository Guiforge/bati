"""G8L-85 sheets into rounds/g8l-85/: ladders (every stage, day above night, the shipped file a stage had before this
task beside the one now, each at its true canvas scale), the emblem before/after crops from the paintings, and still
pairs against kit18.

    python3 -I sheets85.py ladders
    python3 -I sheets85.py emblems
    python3 -I sheets85.py pairs <raw-dir> <kit18-dir>
"""
import pathlib, sys
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
B = ROOT / "content/village/buildings"
ORIG = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-85/orig"
OUT = HERE.parents[1] / "rounds/g8l-85"
STAGES = ["rough", "solid", "grand", "legendary", "mythic"]
KEEP = ["keep_base", "keep_roofed", "keep_full", "keep_hoard", "keep"]
LADDERS = ["farm", "barn", "windmill", "fountain", "quarry", "keep"]
BG = (74, 84, 70)


def save(im: Image.Image, name: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    q = 88
    while True:
        im.convert("RGB").save(OUT / name, quality=q)
        if (OUT / name).stat().st_size < 2_000_000 or q < 50:
            return
        q -= 8


def ladders() -> None:
    for b in LADDERS:
        stages = KEEP if b == "keep" else [s for s in STAGES if (B / b / f"{s}.jour.webp").exists()]
        cols = []  # (label, file day, file night)
        for s in stages:
            o = ORIG / b / f"{s}.jour.webp"
            if o.exists():
                cols.append((f"{s} before", o, ORIG / b / f"{s}.nuit.webp"))
                cols.append((f"{s} now", B / b / f"{s}.jour.webp", B / b / f"{s}.nuit.webp"))
            else:
                cols.append((s, B / b / f"{s}.jour.webp", B / b / f"{s}.nuit.webp"))
        w, h = Image.open(cols[0][1]).size
        sc = 0.42
        cw, ch = round(w * sc), round(h * sc)
        sheet = Image.new("RGB", (cw * len(cols), ch * 2 + 20), BG)
        d = ImageDraw.Draw(sheet)
        for k, (label, fd, fn) in enumerate(cols):
            for r, f in enumerate((fd, fn)):
                im = Image.open(f).convert("RGBA")
                im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
                sheet.paste(im, (k * cw, 20 + r * ch), im)
            d.text((k * cw + 4, 4), label, fill=(255, 230, 120))
        bb = sheet.getbbox()
        save(sheet, f"ladder-{b}.jpg")


def emblems() -> None:
    work = ORIG.parent
    for s in ("s1", "s2", "s3"):
        im = Image.open(work / f"try_{s}_c0.jpg")
        save(im, f"emblems-{s}.jpg")
    im = Image.open(work / "keep85_try.jpg")
    save(im, "keep-base-paintings.jpg")
    save(Image.open(work / "degild_try.jpg"), "degild-barn-farm-windmill.jpg")


def pairs(raw: str, kit: str) -> None:
    raw, kit = pathlib.Path(raw), pathlib.Path(kit)
    for name in ("hero-12-day", "hero-12-night", "level-12-day", "hero-08-day"):
        a = Image.open(kit / f"{name}.jpg").convert("RGB")
        b = Image.open(raw / f"{name}.png").convert("RGB").resize(a.size, Image.LANCZOS)
        pair = Image.new("RGB", (a.width * 2 + 8, a.height), (0, 0, 0))
        pair.paste(a, (0, 0))
        pair.paste(b, (a.width + 8, 0))
        save(pair, f"vs-kit18-{name}.jpg")
    for f in sorted(raw.glob("close-*.png")):
        im = Image.open(f).convert("RGB")
        im.thumbnail((1100, 2400))
        save(im, f"{f.stem}.jpg")


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    {"ladders": ladders, "emblems": emblems, "pairs": lambda: pairs(*rest)}[cmd]()
