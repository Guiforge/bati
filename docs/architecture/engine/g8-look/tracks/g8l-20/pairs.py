"""G8L-20: before | after, day over night, for each repainted stage, on magenta (the cut-out check), into this folder."""
import pathlib, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[6]
CACHE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-20"
HERE = pathlib.Path(__file__).parent
for o in sorted(CACHE.glob("*_orig.webp")):
    b, s = o.name[: -len("_orig.webp")].rsplit("_", 1)
    cells = [o, ROOT / f"content/village/buildings/{b}/{s}.jour.webp", CACHE / f"{b}_{s}_orig.nuit.webp",
             ROOT / f"content/village/buildings/{b}/{s}.nuit.webp"]
    ims = [Image.open(c).convert("RGBA") for c in cells]
    w, h = ims[0].size
    sh = Image.new("RGB", (w, h), (255, 0, 255))
    for i, im in enumerate(ims):
        im = im.resize((w // 2, h // 2))
        sh.paste(im, ((i % 2) * w // 2, (i // 2) * h // 2), im)
    sh.save(HERE / f"pair-{b}-{s}.webp", "WEBP", quality=88)
    print(b, s)
