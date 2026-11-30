"""top85.apply for the R4 FLUX candidate: day, night by relight, provenance, mask, top."""
import json, pathlib, sys
from PIL import Image
W = pathlib.Path("/home/guiforge/Documents/code/bati-engine-lotC")
sys.path[:0] = [str(W / "scripts/bld"), str(W / "scripts/iso")]
import relight
from integrate import ecrire_json, masque
c = int(sys.argv[1])
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/r4-fountain"
d0 = W / "content/village/buildings/fountain"
led = [json.loads(l) for l in (WORK / "ledger.jsonl").read_text().splitlines() if l.strip()]
meta = json.loads((WORK / f"top_fountain_c{c}.json").read_text())
prov = json.loads((d0 / "provenance.json").read_text())
m = json.loads((d0 / "masks.json").read_text())
d = d0 / "mythic.jour.webp"
Image.open(WORK / f"top_fountain_c{c}_cut.webp").convert("RGBA").save(d, "WEBP", quality=90, method=6)
relight.ecrire(d, d0 / "mythic.nuit.webp", comme_avant=False)
k = "content/village/buildings/fountain/mythic"
prov[f"{k}.jour.webp"] = {
    "derived_from": f"~/.cache/bati-art-loop/iso/r4-fountain/top_fountain_c{c}.png (signed original "
                    f"{meta['signed_original']['file']}, sha256 {meta['signed_original']['sha256']}; image 1: the shipped "
                    "legendary on magenta)",
    "how": ("Loop R4 (R2-PRO-04): the top stage repainted as a taller civic fountain, two stacked basins on a "
            "petrified column with crystals, a ring of jets, so it reads as a new and prouder monument than the "
            "legendary; prompt in the R4 paint script (G8L-85 top85.py's brief, FLUX 3 Image), keyed, scaled to at "
            "most 128 x 100 dp with its front corner on the stage anchor (top85.py cut), WebP q90."),
    "licence": "BFL Developer Terms §3.b (EU §4.b): the API account holder owns the output, personal or commercial use",
    "model": "flux-3-image (Black Forest Labs direct API)",
    "prompt": meta["prompt"],
}
prov[f"{k}.nuit.webp"] = {**{x: prov[f"{k}.jour.webp"][x] for x in ("derived_from", "licence", "model")},
                          "how": relight.RELIT + " Loop R4: rebuilt from the new day."}
m["masks"]["mythic"] = masque(Image.open(d).getchannel("A"))
m["top"] = min(Image.open(f).getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
               for f in d0.glob("*.jour.webp"))
ecrire_json(d0 / "provenance.json", dict(sorted(prov.items())))
ecrire_json(d0 / "masks.json", dict(sorted(m.items())))
print("ok", m["top"])
