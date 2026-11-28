"""G8L-19c: the standing stones' night paintings read as bright blue UI markers (the judge). Each night is regraded from
its day painting: cold dim stone, per-channel factors, the shading kept. No paid call.

    python3 -I menhirs.py
"""
import json, pathlib, time
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[6]
K = (0.42, 0.45, 0.56)
prov_path = ROOT / "scripts/provenance.json"
prov = prov_path.read_text()
for i in (1, 2, 3):
    day = Image.open(ROOT / f"assets/images/village/iso/accessoires/menhir_{i}.webp").convert("RGBA")
    r, g, b, a = day.split()
    night = Image.merge("RGBA", (r.point(lambda v: round(v * K[0])), g.point(lambda v: round(v * K[1])),
                                 b.point(lambda v: round(v * K[2])), a))
    key = f"assets/images/village/iso/accessoires/menhir_{i}.nuit.webp"
    night.save(ROOT / key, "WEBP", quality=90, method=6)
    # the "how" inside this key's own entry only: the old text is shared by many night files
    at = prov.index(json.dumps(key) + ": {")
    end = prov.index("}", at)
    how = json.loads(prov[at:end + 1].split(": ", 1)[1])["how"]
    new = (f"its day painting times {K} per channel, cold dim stone (G8L-19c, "
           f"docs/architecture/engine/g8-look/tracks/g8l-19c/menhirs.py, {time.strftime('%Y-%m-%d')})")
    prov = prov[:at] + prov[at:end].replace(json.dumps(how), json.dumps(new)) + prov[end:]
    print(key)
prov_path.write_text(prov)
