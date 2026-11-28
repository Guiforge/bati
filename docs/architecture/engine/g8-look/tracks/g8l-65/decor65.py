"""G8L-65 B: the level 11 beacons (fanal_1) on the roof point of the six tallest trophies G8L-62 flies its gold pennants
from, as decor props riding whatever stage the rank draws. From 11; at 12 the gold pennant takes the tip.

    python3 -I decor65.py      # rewrites content/village/map/decor.json's props (idempotent)
"""
import json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "bld")]
from integrate import ecrire_json  # noqa: E402

UNTIL = None  # kept at 12: the night of 12 must not lose the lights of 11
p = ROOT / "content/village/map/decor.json"
d = json.loads(p.read_text())
props = [x for x in d["props"] if not x["id"].startswith("decor:fanal_1@")]
for f in [x for x in props if x["id"].startswith("decor:fanion_or_1@")]:
    props.append({**f, "id": f["id"].replace("fanion_or_1", "fanal_1"), "name": "fanal_1", "from": 11, "until": UNTIL})
d["props"] = props
ecrire_json(p, d)
print(sum(1 for x in props if x["name"] == "fanal_1"))
