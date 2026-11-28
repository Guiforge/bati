"""G8L-03: content/village/map/ground-paint.json from cut.py's entries, keeping the road layer (G8L-04's) as it is.

    python3 write_json.py && npx biome format --write content/village/map/ground-paint.json
"""
import json, pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
FILE = ROOT / "content" / "village" / "map" / "ground-paint.json"
spec = json.loads(FILE.read_text())
entries = json.loads((pathlib.Path.home() / ".cache" / "bati-g8l-03" / "entries.json").read_text())
roads = [e for e in spec["day"] if e["kind"] == "road"]
spec["day"] = entries + roads
FILE.write_text(json.dumps(spec, indent=2) + "\n")
print(len(spec["day"]), "day layers")
