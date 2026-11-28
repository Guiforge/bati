"""G8L-71: the rampart's standards lose their wolf (there is no wolf in the game): plain cloth inside the woven border.

    python3 -I standards71.py            # etendard_1 and etendard_or_1, day and night, in place; provenance noted

A local edit, no model. Inside a box round the charge (BOX, px of the 240 x 220 canvas, inside the border) every pixel
that is not the cloth's own colour (is_cloth, read on the day file) is a hole, grown 1 px; each hole pixel takes the
cloth above and below it in its column, linearly, so the vertical folds and their light stay. The night file is filled
on the same holes from its own pixels. The `.recul` and `.lune` copies are the bake's (decor-recede.ts).
"""
import json, pathlib, subprocess
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[6]
A = ROOT / "assets/images/village/iso/accessoires"
BOX = {"etendard_1": (113, 72, 141, 116), "etendard_or_1": (107, 72, 140, 117)}


def is_cloth(name: str, p) -> bool:
    r, g, b = p[:3]
    if name == "etendard_1":  # crimson
        return r > 90 and r > 1.6 * g and r > 1.4 * b
    return r > 140 and g > 0.62 * r and b < 0.75 * g  # ochre gold


def holes(name: str) -> Image.Image:
    day = Image.open(A / f"{name}.webp").convert("RGBA")
    px = day.load()
    m = Image.new("L", day.size, 0)
    x0, y0, x1, y1 = BOX[name]
    for y in range(y0, y1):
        for x in range(x0, x1):
            if px[x, y][3] > 200 and not is_cloth(name, px[x, y]):
                m.putpixel((x, y), 255)
    grown = m.filter(ImageFilter.MaxFilter(3))
    # only inside the box: the border and the pole outside it are never touched
    clip = Image.new("L", day.size, 0)
    clip.paste(255, (x0, y0, x1, y1))
    return Image.composite(grown, clip.point(lambda v: 0), clip)


def fill(f: pathlib.Path, m: Image.Image) -> None:
    im = Image.open(f).convert("RGBA")
    px, mp = im.load(), m.load()
    for x in range(im.width):
        ys = [y for y in range(im.height) if mp[x, y]]
        for y in ys:
            up = next((v for v in range(y - 1, -1, -1) if not mp[x, v]), None)
            dn = next((v for v in range(y + 1, im.height) if not mp[x, v]), None)
            if up is None or dn is None:
                continue
            t = (y - up) / (dn - up)
            a, b = px[x, up], px[x, dn]
            px[x, y] = tuple(round(a[k] * (1 - t) + b[k] * t) for k in range(3)) + (px[x, y][3],)
    im.save(f, "WEBP", quality=90, method=6)


def main() -> None:
    led = ROOT / "scripts/provenance.json"
    prov = json.loads(led.read_text())
    note = (" G8L-71: the wolf taken off the cloth (there is no wolf in the game), each hole filled from the cloth above "
            "and below in its column (docs/architecture/engine/g8-look/tracks/g8l-71/standards71.py), no model call.")
    for name in BOX:
        m = holes(name)
        for f in (A / f"{name}.webp", A / f"{name}.nuit.webp"):
            fill(f, m)
            e = prov[str(f.relative_to(ROOT))]
            if "G8L-71" not in e["how"]:
                e["how"] += note
        print(name, m.histogram()[255], "px filled")
    txt = json.dumps(prov, ensure_ascii=False) + "\n"
    r = subprocess.run([str(ROOT / "node_modules/.bin/biome"), "check", "--write", f"--stdin-file-path={led}"],
                       input=txt, capture_output=True, text=True, cwd=ROOT)
    assert r.returncode == 0 and r.stdout, r.stderr
    led.write_text(r.stdout)


if __name__ == "__main__":
    main()
