"""G8L-36: a choice sheet for the owner, candidates never swapped in for good.

    python3 -I candidates.py <out.png> <building> <stage> <levels,comma> <candidate.webp> ...

For each level: the app still (`engine png --view app --ui scrims`, day, state max) as shipped, then once per
candidate with the candidate written over the stage's day sprite for that render only (the shipped bytes are put
back after each, and checked). The sheet: per level, the stills at real size side by side, then the building's
crop at 3 times (the box of every pixel any candidate changed, padded) in the same order. Run from the repo root
with ENGINE_CACHE and TMPDIR set (BOARD.md, one engine cache per worktree).
"""
import hashlib, os, pathlib, subprocess, sys
from PIL import Image, ImageChops, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[6]
TMP = pathlib.Path(os.environ.get("TMPDIR", "/tmp")) / "g8l36-cand"


def still(level: int, out: pathlib.Path) -> Image.Image:
    subprocess.run(["npm", "run", "-s", "engine", "--", "png", "--level", str(level), "--light", "day", "--state", "max",
                    "--view", "app", "--ui", "scrims", "--out", str(out)], cwd=ROOT, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return Image.open(out).convert("RGB")


def main() -> None:
    out, building, stage, levels, *cands = sys.argv[1:]
    TMP.mkdir(parents=True, exist_ok=True)
    sprite = ROOT / "content" / "village" / "buildings" / building / f"{stage}.jour.webp"
    shipped = sprite.read_bytes()
    digest = hashlib.sha256(shipped).hexdigest()
    sections = []
    try:
        for lv in [int(x) for x in levels.split(",")]:
            shots = [still(lv, TMP / f"{building}-{lv}-base.png")]
            for i, c in enumerate(cands):
                Image.open(c).save(sprite, "WEBP", quality=90)
                try:
                    shots.append(still(lv, TMP / f"{building}-{lv}-c{i}.png"))
                finally:
                    sprite.write_bytes(shipped)
            box = None
            for s in shots[1:]:
                b = ImageChops.difference(shots[0], s).convert("L").point(lambda v: 255 if v > 24 else 0).getbbox()
                if b:
                    box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
            w, h = shots[0].size
            box = box or (0, 0, w, h)
            box = (max(0, box[0] - 12), max(0, box[1] - 12), min(w, box[2] + 12), min(h, box[3] + 12))
            sections.append((lv, shots, box))
    finally:
        assert hashlib.sha256(sprite.read_bytes()).hexdigest() == digest, "shipped sprite not restored"
    labels = ["now"] + [chr(ord("A") + i) for i in range(len(cands))]
    rows = []
    for lv, shots, box in sections:
        full = Image.new("RGB", (sum(s.width for s in shots) + 8 * (len(shots) - 1), shots[0].height + 24), (24, 24, 28))
        d = ImageDraw.Draw(full)
        x = 0
        for lab, s in zip(labels, shots):
            full.paste(s, (x, 24))
            d.rectangle([x + box[0], 24 + box[1], x + box[2], 24 + box[3]], outline=(230, 200, 90))
            d.text((x + 6, 6), f"level {lv} day, {lab}, real size", fill=(240, 240, 240))
            x += s.width + 8
        crops = [s.crop(box).resize(((box[2] - box[0]) * 3, (box[3] - box[1]) * 3), Image.LANCZOS) for s in shots]
        zoom = Image.new("RGB", (sum(c.width for c in crops) + 8 * (len(crops) - 1), crops[0].height + 24), (24, 24, 28))
        d = ImageDraw.Draw(zoom)
        x = 0
        for lab, c in zip(labels, crops):
            zoom.paste(c, (x, 24))
            d.text((x + 6, 6), f"level {lv}, {lab}, x3", fill=(240, 240, 240))
            x += c.width + 8
        rows += [full, zoom]
    sheet = Image.new("RGB", (max(r.width for r in rows), sum(r.height + 16 for r in rows)), (24, 24, 28))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height + 16
    sheet.save(out)
    print(out, sheet.size)


if __name__ == "__main__":
    main()
