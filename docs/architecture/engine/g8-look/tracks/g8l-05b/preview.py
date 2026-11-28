"""G8L-05b: preview relight.rallumer (with the rim) on stages, without writing content.
python3 -I preview.py OUT CELL building:stage ...  -> columns: shipped night, relit night, side by side per sprite."""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts/iso"), str(ROOT / "scripts/bld")]
from PIL import Image, ImageDraw  # noqa: E402
import relight as R  # noqa: E402
out, cell, items = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
S = Image.new("RGB", (cell * 2, cell * len(items)), (24, 26, 34))
for i, it in enumerate(items):
    b, s = it.split(":")
    d = ROOT / "content/village/buildings" / b
    jour = Image.open(d / f"{s}.jour.webp").convert("RGBA")
    ancre, _ = R.stade_de(d / f"{s}.nuit.webp")
    for k, im in enumerate((Image.open(d / f"{s}.nuit.webp").convert("RGBA"), R.rallumer(jour, R.SAT, ancre))):
        im = im.crop(jour.getchannel("A").getbbox()); im.thumbnail((cell, cell))
        S.paste(im, (k * cell, i * cell), im)
    ImageDraw.Draw(S).text((2, i * cell), it, fill="white")
S.save(out)
