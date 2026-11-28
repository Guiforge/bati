"""G8L-19c, WOW-CHECKLIST rules 2 and 4: fewer, better effects. Code-drawn dots go (water glints, the campfire's and the
hall's sparks, the grove's firefly dots); the forge keeps its sparks with its darker smoke (brief point 2).

    python3 -I prune.py
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[6]
GONE = {"*": {"drops"}, "campfire": {"sparks"}, "heroes_hall": {"sparks"}, "druid_grove": {"fireflies"}}
for bp in sorted((ROOT / "content/village/buildings").glob("*/building.json")):
    name = bp.parent.name
    b = json.loads(bp.read_text())
    out = GONE["*"] | GONE.get(name, set())
    kept = [e for e in b.get("effects", []) if e["use"] not in out]
    if len(kept) != len(b.get("effects", [])):
        print(name, len(b["effects"]) - len(kept), "removed")
        b["effects"] = kept
        bp.write_text(json.dumps(b) + "\n")
