"""G8L-48: the campfire's mythic stage becomes G8L-44's candidate 1, the bronze brazier on three lions with two banners
(~/.cache/bati-art-loop/iso/g8l-44/campfire_a1_i0, paid for there, not remade). 0 $, content only.

    python3 -I docs/architecture/engine/g8-look/tracks/g8l-48/campfire.py

Put in as G8L-44 put its picks (ship.py apply): the pink left on the ground edge out, the earth pulled toward the
campfire's yard (paint/yards/campfire.webp, hue 31, saturation 0.47; Klein's is 28, 0.49), mythic.jour.webp written on
the same canvas and front corner, its night rebuilt by relight.py with the fire and bowl warmed (the fire is the warmest
light of the village at night), the mythic mask and `top`, provenance, and the mythic-only hand points moved onto the
new painting: the two animated flames and the six fire lights in the bowl, the smoke over the flame, the stoker on
the earth in front of the left lion.
"""
import importlib.util
import json
import pathlib
import sys

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
G44 = HERE.parent / "g8l-44"
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "bld")]


def mod(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


S = mod("ship44", G44 / "ship.py")  # unpink, glow, its paint.py's CACHE
A = mod("archery44", G44 / "archery.py")  # regrade
import relight  # noqa: E402
from integrate import ecrire_json, masque  # noqa: E402

D = ROOT / "content/village/buildings/campfire"
PICK = "campfire_a1_i0"
YARD = (31 / 360, 0.45)
GROUND_Y = 880  # canvas px: the earth's back edge sits under it, the banners' cloth over it
# canvas px: the flame and the bowl, lit as a lamp lights paint (cx, cy, rx, ry, gain)
S.GLOW["campfire"] = [(445, 640, 120, 130, 1.7), (445, 800, 230, 110, 1.15)]
POINTS = {
    "g8l19c_fire_left_mythic": [412, 735],
    "g8l19c_fire_right_mythic": [482, 728],
    "lit_mythic_0": [445, 560],
    "lit_mythic_1": [400, 660],
    "lit_mythic_2": [490, 650],
    "lit_mythic_3": [445, 735],
    "lit_mythic_4": [370, 760],
    "lit_mythic_5": [525, 755],
    "sign_smoke_small_mythic": [445, 570],
    "g8l25_stoker_mythic": [300, 1000],
    "anchor1": [445, 545],  # the magic of rank 10, on the flame's top: the old point stood over the empty canvas
}


def main():
    cut = Image.open(S.P.CACHE / f"{PICK}.cut.webp").convert("RGBA")
    # unpink only on the ground's edge (under GROUND_Y): above it, it greyed the red banners' cloth
    day = cut.copy()
    day.paste(S.unpink(cut.copy()).crop((0, GROUND_Y, cut.width, cut.height)), (0, GROUND_Y))
    A.YARD = YARD
    day = A.regrade(day)
    assert day.size == Image.open(D / "mythic.jour.webp").size
    day.save(D / "mythic.jour.webp", "WEBP", quality=90, method=6)
    day = Image.open(D / "mythic.jour.webp").convert("RGBA")
    relight.ecrire(D / "mythic.jour.webp", D / "mythic.nuit.webp", comme_avant=False)
    S.glow("campfire", day, D / "mythic.nuit.webp")

    side = json.loads((S.P.CACHE / f"{PICK}.json").read_text())
    prov = json.loads((D / "provenance.json").read_text())
    k = "content/village/buildings/campfire/mythic"
    prov[f"{k}.jour.webp"] = {
        "model": f"{side['model']} ({side['provider']})", "licence": side["licence"],
        "derived_from": f"~/.cache/bati-art-loop/iso/g8l-44/{PICK}.png (signed original {side['signed_original']['file']})",
        "how": ("G8L-48: the owner's pick of G8L-44's three campfire mythic candidates (candidate 1, the bronze brazier on "
                "lions), a FLUX 3 Image Klein edit of the previous mythic (tracks/g8l-44/ship.py campfire), keyed from "
                "magenta on its canvas and front corner, the pink on its ground edge taken out, its earth regraded toward "
                "the campfire's yard (tracks/g8l-48/campfire.py), WebP q90."),
    }
    prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "model": "none (offline relight)",
                              "derived_from": f"{k}.jour.webp",
                              "how": relight.RELIT + " G8L-48: rebuilt from the new day, its fire and bowl warmed (campfire.py GLOW)."}
    ecrire_json(D / "provenance.json", dict(sorted(prov.items())))

    m = json.loads((D / "masks.json").read_text())
    m["masks"]["mythic"] = masque(day.getchannel("A"))
    m["top"] = min(Image.open(D / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for s in ("rough", "solid", "grand", "legendary", "mythic"))
    ecrire_json(D / "masks.json", dict(sorted(m.items())))
    h = json.loads((D / "hand.json").read_text())
    h["points"] |= POINTS
    h["points"] = dict(sorted(h["points"].items()))
    ecrire_json(D / "hand.json", h)
    print(json.dumps({"top": m["top"]}))


if __name__ == "__main__":
    main()
