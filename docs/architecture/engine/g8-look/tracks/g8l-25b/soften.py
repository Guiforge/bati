"""G8L-25b pass 2 (verdict-anim-5, rule 2): the herbalist's painting (her basket-pot read as "a pot with a black outline"
beside the cook) carries the thick black contour of the early villager sheets. Its outer ink ring is taken off: an
opaque pixel within RING px of the transparent edge and darker than DARK goes transparent, the inner ink lines stay.
The sidecar's tap mask is rewritten from the new alpha by its own rule (a block is 1 when any pixel is over half
opaque).

    python3 -I soften.py herbalist
"""
import json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[6]
PIECES = ROOT / "assets/images/village/iso/pieces"
PROV = ROOT / "scripts/provenance.json"
RING, DARK = 4, 60


def soften(role: str) -> None:
    path = PIECES / f"villageois_{role}_face.webp"
    im = Image.open(path).convert("RGBA")
    a = im.getchannel("A").point(lambda v: 255 if v > 128 else 0)
    inner = a.filter(ImageFilter.MinFilter(2 * RING + 1))
    ring = ImageChops.subtract(a, inner)
    dark = im.convert("L").point(lambda v: 255 if v < DARK else 0)
    cut = ImageChops.multiply(ring, dark).filter(ImageFilter.MaxFilter(3))
    alpha = ImageChops.subtract(im.getchannel("A"), cut).filter(ImageFilter.GaussianBlur(0.5))
    im.putalpha(ImageChops.darker(alpha, im.getchannel("A")))
    im.save(path, "WEBP", quality=90, method=6)
    side = path.with_suffix(".json")
    meta = json.loads(side.read_text())
    m = meta["mask"]
    bits = im.getchannel("A").point(lambda v: 255 if v > 128 else 0)
    m["rows"] = ["".join("1" if bits.crop((x * m["step"], y * m["step"], (x + 1) * m["step"], (y + 1) * m["step"])).getbbox()
                         else "0" for x in range(m["w"])) for y in range(m["h"])]
    side.write_text(json.dumps(meta))
    prov = json.loads(PROV.read_text())
    key = f"assets/images/village/iso/pieces/villageois_{role}_face.webp"
    note = (" G8L-25b: its outer black ink ring taken off by docs/architecture/engine/g8-look/tracks/g8l-25b/soften.py "
            "(rule 2), the tap mask rewritten from the new alpha.")
    if note not in prov[key].get("how", ""):
        prov[key]["how"] = prov[key].get("how", "") + note
        prov[key]["edited"] = True
    PROV.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")
    print(role)


if __name__ == "__main__":
    for r in sys.argv[1:]:
        soften(r)
