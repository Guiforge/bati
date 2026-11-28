"""G8L-67: hand points moved onto the repainted stages (read off points.py's grids, canvas px), the points of the old
art that the new one has no place for removed, and the barn's and the tent's lights re-gated. Run once before
`nw.py apply` (relight.py reads the stage's pane_/doorway_ points for its lit windows). Re-running changes nothing.

    python3 -I points67.py
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "bld")]
from integrate import ecrire_json  # noqa: E402

B = ROOT / "content/village/buildings"

MOVE = {
    "barn": {
        "anchor0": [685, 589], "anchor1": [325, 664],  # window: the high dormer; magic: the gilded sheaf
        "pane_legendary_0": [565, 584], "pane_legendary_1": [537, 764], "pane_legendary_2": [677, 709],
        "pane_legendary_3": [755, 681], "doorway_legendary_0": [305, 769],
        "lit_legendary_0": [565, 584], "lit_legendary_1": [537, 764], "lit_legendary_2": [677, 709],
        "pane_mythic_0": [582, 624], "pane_mythic_1": [685, 589], "doorway_mythic_0": [340, 740],
        "lit_mythic_0": [582, 624], "lit_mythic_1": [685, 589], "lit_mythic_2": [340, 740],
    },
    "farm": {
        "anchor0": [479, 600], "sign_smoke_chimney_mythic": [479, 596],  # the middle chimney
        "anchor1": [450, 708], "lit_mythic_0": [292, 763], "anchor2": [565, 893],  # a dormer, the front window, the cob
    },
    "tent": {
        "anchor0": [525, 504], "anchor1": [357, 679],  # the pennant, the crossed spears
        "lit_mythic_0": [342, 756], "lit_mythic_1": [405, 844], "lit_mythic_2": [406, 749], "lit_mythic_3": [375, 800],
    },
    "windmill": {
        "anchor0": [227, 730], "anchor1": [459, 623], "anchor2": [455, 473], "anchor3": [510, 308],
        "hub_mythic": [455, 473],
        "lit_mythic_0": [459, 623], "lit_mythic_1": [605, 825], "lit_mythic_2": [277, 890],
        "lit_mythic_3": [406, 545], "lit_mythic_4": [590, 545], "lit_mythic_5": [172, 823],
        "pane_mythic_0": [459, 623], "pane_mythic_1": [605, 825], "pane_mythic_2": [277, 890],
        "pane_mythic_3": [406, 545], "pane_mythic_4": [590, 545], "pane_mythic_5": [172, 823],
    },
}
# the old art's openings with no counterpart on the new one
DROP = {
    "barn": r"^(doorway_legendary_[123]|pane_mythic_[2-9]|doorway_mythic_[123])$",
    "farm": r"^$",
    "tent": r"^lit_mythic_[45]$",
    "windmill": r"^doorway_mythic_\d$",
}
TENT_LIGHTS_DROPPED = {"hand:lit_mythic_4", "hand:lit_mythic_5"}
LEG, MYTH = {"base": 7, "rank": 3}, {"base": 10, "rank": 3}

for b, pts in MOVE.items():
    f = B / b / "hand.json"
    h = json.loads(f.read_text())
    h["points"] = {k: v for k, v in h["points"].items() if not re.match(DROP[b], k)} | pts
    h["points"] = dict(sorted(h["points"].items()))
    ecrire_json(f, h)

# the barn's grand windows were lit at every rank from 3: now each stage lights its own
f = B / "barn" / "building.json"
d = json.loads(f.read_text())
lights = [lt for lt in d["lights"] if not re.match(r"hand:lit_(legendary|mythic)_", lt["at"])]
for lt in lights:
    if lt["at"].startswith("hand:lit_grand_"):
        lt["until"] = LEG
lights += [{"at": f"hand:lit_legendary_{i}", "from": LEG, "kind": "window", "until": MYTH} for i in range(3)]
lights += [{"at": f"hand:lit_mythic_{i}", "from": MYTH, "kind": "window"} for i in range(3)]
d["lights"] = lights
ecrire_json(f, d)

f = B / "tent" / "building.json"
d = json.loads(f.read_text())
d["lights"] = [lt for lt in d["lights"] if lt["at"] not in TENT_LIGHTS_DROPPED]
ecrire_json(f, d)
