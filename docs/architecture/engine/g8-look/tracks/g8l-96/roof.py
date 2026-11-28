"""G8L-96: the mythic barn's red roof lowered by about 15 % saturation, no repaint (no API call).

Judges found G8L-95's roof the loudest red on the screen, pulling the eye from the trophies. The day sprite's
saturation is scaled by 1 - CUT under a feathered mask of the roof only: red-hued, saturated tiles (a hue key),
minus soft boxes over the two red door leaves, which keep their red. Alpha is untouched. The night is rebuilt from
the new day by scripts/bld/relight.py, as G8L-85/95 made it (comme_avant=False).

    python3 -I docs/architecture/engine/g8-look/tracks/g8l-96/roof.py [--mask out.png]   # rewrites day and night
"""
import json, pathlib, sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[6]
D = ROOT / "content/village/buildings/barn"
CUT = 0.15
HUE = (-16, 22)          # degrees: tile reds; the sandstone sits near 30-40 and the hay higher
SAT_MIN = (0.30, 0.45)   # ramp on HSV saturation: pale reds stay out
VAL_MIN = (0.30, 0.45)   # ramp on HSV value: dark red-brown ink and wood stay out
FLOOR = 830              # no roof below this row (wagon, sacks); feathered by the blur
DOORS = [(190, 715, 275, 905), (340, 735, 410, 955)]  # the two red leaves, in the 896x1152 canvas
FEATHER = 3


def mask(day: Image.Image) -> Image.Image:
    h, s, v = day.convert("RGB").convert("HSV").split()
    lo, hi = (HUE[0] % 360) * 255 // 360, HUE[1] * 255 // 360
    hue = h.point(lambda v: 255 if v >= lo or v <= hi else 0)
    sat = s.point(lambda v: max(0, min(255, int((v / 255 - SAT_MIN[0]) / (SAT_MIN[1] - SAT_MIN[0]) * 255))))
    val = v.point(lambda x: max(0, min(255, int((x / 255 - VAL_MIN[0]) / (VAL_MIN[1] - VAL_MIN[0]) * 255))))
    m = ImageChops.multiply(ImageChops.multiply(hue, sat), val)
    ImageDraw.Draw(m).rectangle((0, FLOOR, day.width, day.height), fill=0)
    doors = Image.new("L", day.size, 0)
    ImageDraw.Draw(doors).rectangle(DOORS[0], fill=255)
    ImageDraw.Draw(doors).rectangle(DOORS[1], fill=255)
    m = ImageChops.subtract(m, doors.filter(ImageFilter.GaussianBlur(4)))
    return ImageChops.multiply(m, day.getchannel("A")).filter(ImageFilter.GaussianBlur(FEATHER))


def mean_sat(img: Image.Image, m: Image.Image) -> float:
    s = img.convert("RGB").convert("HSV").getchannel("S").tobytes()
    w = m.tobytes()
    tot = sum(w)
    return sum(a * b for a, b in zip(s, w)) / tot / 255


def main() -> None:
    day_p = D / "mythic.jour.webp"
    day = Image.open(day_p).convert("RGBA")
    m = mask(day)
    if "--mask" in sys.argv:
        m.save(sys.argv[sys.argv.index("--mask") + 1])
    h, s, v = day.convert("RGB").convert("HSV").split()
    s2 = Image.composite(s.point(lambda x: round(x * (1 - CUT))), s, m)
    out = Image.merge("HSV", (h, s2, v)).convert("RGB")
    out = Image.composite(out, day.convert("RGB"), m.point(lambda x: 255 if x else 0))  # off-mask pixels byte-identical
    out.putalpha(day.getchannel("A"))
    before = mean_sat(day, m)
    out.save(day_p, "WEBP", quality=90, method=6)
    after_img = Image.open(day_p).convert("RGBA")
    assert after_img.getchannel("A").tobytes() == day.getchannel("A").tobytes(), "alpha moved"
    print(f"roof mean saturation (mask-weighted): {before:.3f} -> {mean_sat(after_img, m):.3f}")
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json
    relight.ecrire(day_p, D / "mythic.nuit.webp", comme_avant=False)
    p = D / "provenance.json"
    prov = json.loads(p.read_text())
    note = (" G8L-96: the roof's saturation lowered by 15 % under a feathered hue mask of the roof only (the red doors"
            " kept) by docs/architecture/engine/g8-look/tracks/g8l-96/roof.py; alpha identical, no repaint.")
    for k in ("jour", "nuit"):
        e = prov[f"content/village/buildings/barn/mythic.{k}.webp"]
        if "G8L-96" not in e["how"]:
            e["how"] += note
    ecrire_json(p, dict(sorted(prov.items())))


if __name__ == "__main__":
    main()
