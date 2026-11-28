"""G8L-62: the props the whole town takes at 11 and 12 (decor.json), idempotent: every prop whose id this script writes
is replaced, nothing else moves.

    11  ten more lanterns on the outer streets and the roads out of the gates (G8L-55's nine are on the heart's
        streets), a cloth banner on each of the rampart's ends, the corner and both sides of the south gate
    12  a gilded pennant on the highest point of six buildings (whatever stage the hero's rank draws: decor.ts roofFoot
        reads the stage's roof point, props62.py roofs), gilded standards at the south gate and the east road

    python3 -I decor62.py
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[6]
F = ROOT / "content/village/map/decor.json"
# decor.json before this task (git show 1669051d3:content/village/map/decor.json), so a rerun replaces what it added
BASE = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-62/decor.base.json"

LAMPS11 = [(-2, -4), (4, -2), (2, 3), (2, 8), (-3, 8), (-1, -7), (6, -3), (19, 15), (20, 16)]
BANNERS11 = [(3, 16), (10, 16), (13, 16), (17, 16), (17, 12)]
STANDARDS12 = [(11, 17), (13, 19), (20, 10)]
PENNANTS12 = ["wizard_tower", "observatory", "heroes_hall", "watchtower", "champion_arena", "castle_wall"]
CELL = {"castle_wall": (18, 8)}  # behind the gatehouse is the armory
STAGES = ("rough", "solid", "grand", "legendary", "mythic")


def prop(name, cell, frm, **kw):
    p = {"building": None, "cell": list(cell), "foot": None, "footprint": [1, 1], "from": frm,
         "id": f"decor:{name}@{cell[0]},{cell[1]}", "mirror": None, "name": name, "offIsland": None, "onTop": None,
         "roofOffset": None, "until": None}
    p.update(kw)
    return p


def text(p):
    """One prop as decor.json writes it (Biome's layout: arrays inline, a long roofOffset one key a line)."""
    def v(x):
        if isinstance(x, dict) and len(x) > 4:  # past Biome's line width: one key a line
            return "{\n" + ",\n".join(f"        {json.dumps(k)}: {v(y)}" for k, y in x.items()) + "\n      }"
        if isinstance(x, dict):
            return "{ " + ", ".join(f"{json.dumps(k)}: {v(y)}" for k, y in x.items()) + " }"
        return json.dumps(x)
    return "    {\n" + ",\n".join(f"      {json.dumps(k)}: {v(y)}" for k, y in p.items()) + "\n    }"


def main():
    base = BASE.read_text()
    lay = json.loads((ROOT / "content/village/map/layout.json").read_text())
    at = {p["building"]: p["at"] for p in lay["placements"]}
    new = [prop("lanterne_2", c, 11) for c in LAMPS11]
    new += [prop("etendard_1", c, 11) for c in BANNERS11]
    new += [prop("etendard_or_1", c, 12) for c in STANDARDS12]
    for b in PENNANTS12:
        roof = {s: [0, 6] for s in STAGES if f"{b}_{s}" in lay["roofPoints"]}
        # its cell is the one behind the building's back corner (free, and never under its own shadow): what it draws on
        # is the roof
        cell = CELL.get(b, (at[b][0] - 1, at[b][1] - 1))
        new.append(prop("fanion_or_1", cell, 12, building=b, onTop=b, roofOffset=roof))
    head, tail = base.rstrip().rsplit("\n  ]", 1)
    assert tail.strip() == "}", tail
    F.write_text(head + ",\n" + ",\n".join(text(p) for p in new) + "\n  ]\n}\n")
    assert len(json.loads(F.read_text())["props"]) == len(json.loads(base)["props"]) + len(new)
    print(len(new), "props")


main()
