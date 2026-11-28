"""G8L-35: the heart becomes the monument. Rerunnable, 0 $, writes content only.

    python3 -I docs/architecture/engine/g8-look/tracks/g8l-35/apply.py [--foot DX,DY]

1. The campfire's `crowns`: the monument's three paintings (moved into its folder, `monument_fondation`,
   `monument_chantier`, `monument`) worn from village level 10, 11 and 12, at the scale the decor piece had
   (0.2223 dp per px), standing `--foot` dp from the plot's front corner (default: see --foot), each with
   two small brazier flames at its foot and their fire light by night.
2. Their tap masks in masks.json (scripts/bld/integrate.py `masque`), their points in hand.json.
3. The old decor pieces at (-3, -5), their art entries, the landmark list and the flagstone square's ground
   dressing (square.webp, its provenance) go.
Then `biome format --write` on the JSON it touched.
"""

import argparse
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "bld"), str(ROOT / "scripts" / "iso")]
from integrate import masque  # noqa: E402
from PIL import Image  # noqa: E402

C = ROOT / "content/village/buildings/campfire"
MAP = ROOT / "content/village/map"
GROUND = ROOT / "content/village/paint/ground"
DP_PER_PX = 0.2223  # src/engine/scene/decor.ts PIECE_DP_PER_PX: the size the monument was drawn at as decor
SCALE = DP_PER_PX * 384 / 48  # building.json scale giving that dp per px (ART_CELL_PX / CELL_DP)
FOOT_PX = (288, 987)  # the square's front corner on the 576 x 1024 canvas (the decor's 212/220 foot line)
# where each stage's two flames stand, canvas px: on the painted bowls at 11 and 12 (the right one cold at 11,
# lit now), at the square's front edges at 10 (no bowls yet)
BRAZIERS = {
    "monument_fondation": [(150, 915), (426, 915)],
    "monument_chantier": [(77, 742), (484, 786)],
    "monument": [(119, 744), (464, 745)],
}
LEVELS = {"monument_fondation": 10, "monument_chantier": 11, "monument": 12}


def load(p):
    return json.loads(p.read_text())


def dump(p, d, indent=None):
    # compact for biome to lay out, except where the file keeps every object open (ground-paint.json)
    p.write_text(json.dumps(d, indent=indent, ensure_ascii=False) + "\n")


def main():
    ap = argparse.ArgumentParser()
    # 12 dp right, 36 dp down: the most of the monument shown (91.8 % at worst, level 10) that keeps the heroes hall
    # behind it under the cover ceiling (18.4 % at 11, engine-cover's 18.7 %); the spike's place (-12, 28) hid the
    # monument's foot behind the fountain (13.8 % at 10) and the well behind its scaffold (25.5 % at 11)
    ap.add_argument("--foot", default="12,36", help="the square's front corner from the plot's, dp")
    dx, dy = (float(v) for v in ap.parse_args().foot.split(","))
    # the anchor is the canvas point on the plot's front corner
    anchor = [round(FOOT_PX[0] - dx / DP_PER_PX), round(FOOT_PX[1] - dy / DP_PER_PX)]

    masks = load(C / "masks.json")
    hand = load(C / "hand.json")
    b = load(C / "building.json")
    crowns = []
    for v, lvl in LEVELS.items():
        alpha = Image.open(C / f"{v}.jour.webp").convert("RGBA").getchannel("A")
        masks["masks"][v] = masque(alpha)
        pts = []
        for side, p in zip(("left", "right"), BRAZIERS[v]):
            name = f"g8l35_brazier_{side}_{v}"
            hand["points"][name] = list(p)
            pts.append(f"hand:{name}")
        crowns.append({
            "anchor": anchor,
            "effects": [{"at": a, "count": 1, "use": "brazier.small"} for a in pts],
            "from": lvl,
            "lights": [{"at": a, "from": {"rank": 0}, "kind": "fire"} for a in pts],
            "scale": round(SCALE, 4),
            "visual": v,
        })
    hand["points"] = dict(sorted(hand["points"].items()))
    b["crowns"] = crowns
    b = dict(sorted(b.items()))
    dump(C / "masks.json", masks)
    dump(C / "hand.json", hand)
    dump(C / "building.json", b)

    decor = load(MAP / "decor.json")
    decor["props"] = [p for p in decor["props"] if not p["name"].startswith("piece_monument")]
    dump(MAP / "decor.json", decor)
    art = load(MAP / "art.json")
    for group in art.values():
        if isinstance(group, dict):
            for k in [k for k in group if k.startswith("piece_monument")]:
                del group[k]
    dump(MAP / "art.json", art)
    layout = load(MAP / "layout.json")
    layout["zoom"].pop("landmarks", None)
    dump(MAP / "layout.json", layout)
    paint = load(MAP / "ground-paint.json")
    paint["day"] = [e for e in paint["day"] if e["source"] != "square.webp"]
    dump(MAP / "ground-paint.json", paint, 2)
    prov = load(GROUND / "provenance.json")
    prov.pop("square.webp", None)
    dump(GROUND / "provenance.json", prov)
    (GROUND / "square.webp").unlink(missing_ok=True)

    files = [C / "masks.json", C / "hand.json", C / "building.json", MAP / "decor.json", MAP / "art.json",
             MAP / "layout.json", MAP / "ground-paint.json", GROUND / "provenance.json"]
    subprocess.run(["npx", "biome", "format", "--write", *map(str, files)], cwd=ROOT, check=True)
    print(json.dumps({"anchor": anchor, "scale": round(SCALE, 4)}))


if __name__ == "__main__":
    main()
