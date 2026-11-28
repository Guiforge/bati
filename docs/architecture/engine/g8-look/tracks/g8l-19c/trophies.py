"""G8L-19c: every trophy lives. Painted flames (fx.flame) on the fires the paintings hold, torches by the doors and on
posts where a night pool had no source, a great fire's light thrown round the mythic forge's tower. Points in art px of
each stage's painting, read on a grid of its night image; gates copied from the stage's own lights.

    python3 -I trophies.py      # idempotent: rewrites only the g8l19c_* points and their entries
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[6]
B = ROOT / "content/village/buildings"
R = {"rough": (1, 3), "solid": (3, 5), "grand": (5, 7), "legendary": (7, 10), "mythic": (10, None)}
HALL = {"rough": (1, 3), "solid": (3, 4), "grand": (4, 5), "mythic": (5, None)}

# building: [(stage, name, [x, y], effect use or None, light kind or None)]
PLACES = {
    "heroes_hall": [
        ("rough", "torch_post", [437, 842], "torch", "fire"),
        ("rough", "torch_yard", [211, 1005], "torch.post", "fire"),
        ("mythic", "sconce_left", [300, 615], "torch", "fire"),
        ("mythic", "sconce_right", [455, 625], "torch", "fire"),
        ("mythic", "doors_blaze", [370, 690], None, "blaze"),
    ],
    "forge": [
        ("grand", "hearth", [329, 812], "brazier.small", "blaze"),
        ("grand", "lantern", [426, 720], "torch", "fire"),
        ("mythic", "tower", [441, 226], "brazier", "blaze"),
        ("mythic", "tower_smoke", [441, 150], "smoke.forge", None),
        ("mythic", "tower_sparks", [441, 190], "sparks", None),
    ],
    "campfire": [
        ("rough", "fire", [436, 992], "brazier.small", "blaze"),
        ("grand", "fire", [455, 968], "brazier.small", "blaze"),
        ("mythic", "fire_left", [420, 870], "brazier", "blaze"),
        ("mythic", "fire_right", [482, 860], "brazier", None),
    ],
    # tried and dropped: a slate capsule down each of the mythic high road's neon falls read as a hard dark bar (rule 2)
    "high_road": [],
    "tent": [("rough", "ring", [539, 985], "torch", "pool")],
    "well": [("rough", "torch_post", [300, 990], "torch.post", "fire")],
    "training_dummy": [("rough", "torch_post", [516, 1013], "torch.post", "fire")],
}


def gate(building: str, stage: str) -> dict:
    lo, hi = (HALL if building == "heroes_hall" else R)[stage]
    out = {"from": {"rank": lo}}
    if hi:
        out["until"] = {"rank": hi}
    return out


def main() -> None:
    for building, places in PLACES.items():
        bp, hp = B / building / "building.json", B / building / "hand.json"
        b, h = json.loads(bp.read_text()), json.loads(hp.read_text())
        h["points"] = {k: v for k, v in h["points"].items() if not k.startswith("g8l19c_")}
        b["effects"] = [e for e in b.get("effects", []) if not e["at"].startswith("hand:g8l19c_")]
        b["lights"] = [e for e in b.get("lights", []) if not e["at"].startswith("hand:g8l19c_")]
        for stage, name, at, use, light in places:
            key = f"g8l19c_{name}_{stage}"
            h["points"][key] = at
            if use:
                b["effects"].append({"at": f"hand:{key}", "count": 1, **gate(building, stage), "use": use})
            if light:
                b["lights"].append({"at": f"hand:{key}", **gate(building, stage), "kind": light})
        h["points"] = dict(sorted(h["points"].items()))
        bp.write_text(json.dumps(b) + "\n")  # biome formats it
        hp.write_text(json.dumps(h) + "\n")
        print(building, len(places))


if __name__ == "__main__":
    main()
