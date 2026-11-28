"""G8L-25b (from G8L-25's place.py): the rigs' presets and where each one works. Points in art px of each stage's painting (a worker's feet, a
window's centre for a figure passing it), gates copied from the stage's ranks as G8L-19c's trophies.py does.

    python3 -I place.py      # idempotent: rewrites only the g8l25_* points, their entries and the rig presets; then
                             # npx biome format --write on the files it names
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[6]
B = ROOT / "content/village/buildings"
PRESETS = ROOT / "content/village/effects/presets.json"
R = {"rough": (1, 3), "solid": (3, 5), "grand": (5, 7), "legendary": (7, 10), "mythic": (10, None)}
HALL = {"rough": (1, 3), "solid": (3, 4), "grand": (4, 5), "mythic": (5, None)}

# rigs.py's parts: `at` = the part's joint in figure px from the feet, px its square (work/parts.json)
PARTS = json.loads((pathlib.Path(__file__).resolve().parent / "work" / "parts.json").read_text())
# rig preset: (figure, [(part, motion, parent part or None)] in drawing order (earlier under later), burst at figure px)
# The burst sits where the tool's head is at the blow (rigPose at the impact, read by bursts.ts).
RIGS = {
    "smith": ("smith", [("legs", "still", None), ("tool", "strike.tool", "body"), ("body", "strike.body", None)],
              [123, -53]),
    "drill": ("champion", [("legs", "still", None), ("body", "drill.body", None), ("tool", "drill.tool", "body")], None),
    "elder": ("sage", [("legs", "still", None), ("tool", "elder.tool", "body"), ("body", "elder.body", None),
                       ("head", "elder.head", "body")], None),
    "water": ("well", [("legs", "still", None), ("tool", "haul.tool", "body"), ("body", "haul.body", None)], None),
    "cook": ("cook", [("legs", "still", None), ("tool", "stir.tool", "body"), ("body", "stir.body", None)], None),
    "stoker": ("poker", [("legs", "still", None), ("tool", "poke.tool", "body"), ("body", "poke.body", None)],
               [92, -4]),
    "wrestlers": ("wrestlers", [("legs", "still", None), ("body", "wrestle.body", None)], None),
    "mower": ("mower", [("legs", "still", None), ("tool", "mow.tool", "body"), ("body", "mow.body", None)], None),
    # pass 2: the soldier repainted with a broad wooden sword and his own straw dummy, which takes the blow
    "spar": ("soldier", [("target", "spar.target", None), ("legs", "still", None), ("tool", "spar.tool", "body"),
                         ("body", "spar.body", None)], None),
}
# pass 2 (verdict-anim-5): switched off, their figures cannot carry it yet (a still elder with no staff, a blade that
# slides with no handle, a hug for a fight, a wire sword). Presets and parts stay; their places stay listed below and
# are not written, so a repaint brings one back by leaving this set.
OFF = {"drill", "elder", "wrestlers", "mower"}

# symbolic scale (the owner's note: proportions may break so a worker reads at phone size): times a standing villager.
# 1.5 for the ones the eye should find first; 2.0 was tried on the smith and the well woman and made giants as tall as
# the forge's door and the well's beam (tracks/g8l-25b/scale/)
SCALE = {"smith": 1.5, "water": 1.5, "wrestlers": 1.5, "cook": 1.4, "stoker": 1.4, "mower": 1.4, "drill": 1.3,
         "elder": 1.3, "spar": 1.2}
# the smith stands where his hammer, at his scale, falls on the anvil: (anvil, facing left) -> feet
ANVILS = {"rough": [427, 962], "solid": [407, 912], "grand": [492, 862], "legendary": [487, 932], "mythic": [467, 932]}


def smith_feet(stage: str) -> list:
    bx, by = RIGS["smith"][2]
    ax, ay = ANVILS[stage]
    return [round(ax + SCALE["smith"] * bx), round(ay - SCALE["smith"] * by)]


# building: [(stage, name, [x, y] the feet in the stage's art px, rig preset)]
PLACES = {
    # beside each stage's anvil, facing it: the hammer falls on its face
    "forge": [(stage, "smith", smith_feet(stage), "rig.smith.left") for stage in ANVILS],
    # a soldier drilling at the post, the post on his sword side
    "training_dummy": [
        ("rough", "drill", [375, 985], "rig.drill"),
        ("solid", "drill", [360, 1000], "rig.drill"),
        ("grand", "drill", [430, 880], "rig.drill"),
        ("legendary", "drill", [420, 850], "rig.drill"),
        ("mythic", "drill", [420, 860], "rig.drill"),
    ],
    # the soldier at his own dummy, in the grass left of the training post's shed (pass 2)
    "training_dummy#spar": [
        ("rough", "spar", [190, 1010], "rig.spar"),
        ("solid", "spar", [180, 1020], "rig.spar"),
        ("grand", "spar", [240, 900], "rig.spar"),
        ("legendary", "spar", [230, 870], "rig.spar"),
        ("mythic", "spar", [230, 880], "rig.spar"),
    ],
    # an elder at the hall's door, leaning on his staff
    "heroes_hall": [
        ("rough", "elder", [423, 971], "rig.elder"),
        ("solid", "elder", [660, 900], "rig.elder"),
        ("grand", "elder", [680, 900], "rig.elder"),
        ("mythic", "elder", [640, 960], "rig.elder"),
    ],
    # a woman at the right of the well, facing it, drawing a bucket over its rim (at its left the farmer stands)
    "well": [
        ("rough", "water", [565, 1045], "rig.water.left"),
        ("solid", "water", [560, 1020], "rig.water.left"),
        ("grand", "water", [620, 1005], "rig.water.left"),
        ("legendary", "water", [660, 975], "rig.water.left"),
        ("mythic", "water", [660, 925], "rig.water.left"),
    ],
    # the same at the fountain's right basin, facing it
    "fountain": [
        ("rough", "water", [690, 980], "rig.water.left"),
        ("solid", "water", [790, 900], "rig.water.left"),
        ("grand", "water", [800, 925], "rig.water.left"),
        ("legendary", "water", [790, 925], "rig.water.left"),
        ("mythic", "water", [770, 895], "rig.water.left"),
    ],
    # a cook stirring the pot, left of the fire; at the great fire, a man stoking it from its right (its left is crowded)
    "campfire": [
        ("rough", "cook", [335, 1010], "rig.cook"),
        ("solid", "cook", [330, 1005], "rig.cook"),
        ("grand", "cook", [330, 960], "rig.cook"),
        ("legendary", "cook", [335, 935], "rig.cook"),
        ("mythic", "stoker", [620, 900], "rig.stoker.left"),
    ],
    # two wrestlers on the arena's floor
    "champion_arena": [("mythic", "wrestlers", [330, 850], "rig.wrestlers")],
    # a mower in the grass left of the mill, clear of its house
    "windmill": [
        ("rough", "mower", [120, 1040], "rig.mower"),
        ("solid", "mower", [120, 1040], "rig.mower"),
        ("grand", "mower", [100, 1040], "rig.mower"),
        ("legendary", "mower", [100, 1040], "rig.mower"),
        ("mythic", "mower", [70, 1050], "rig.mower"),
    ],
}
# the judge's dark trophies by night (arena, fountain, great tree): a torch on a post at the front left of every stage,
# its light spilt on the ground (building: [x, y] art px, shared by its stages, which all stand on one anchor)
TORCHES = {"fountain": [250, 990], "druid_grove": [250, 1010], "champion_arena": [250, 990]}
# the hall had one torch while the campfire stole the show: a torch on a post beside its stairs at solid and grand
HALL_TORCHES = [("solid", [560, 885]), ("grand", [590, 885])]
def gate(building: str, stage: str) -> dict:
    lo, hi = (HALL if building in ("heroes_hall", "champion_arena") else R)[stage]  # four stages, as the hall
    out = {"from": {"rank": lo}}
    if hi:
        out["until"] = {"rank": hi}
    return out


def presets() -> None:
    p = json.loads(PRESETS.read_text())
    p = {k: v for k, v in p.items() if not (k.startswith("rig.") or k.startswith("fx.rig."))}
    for fig, parts in PARTS.items():
        for part, v in parts.items():
            px = v["px"]
            p[f"fx.rig.{fig}.{part}"] = {
                "kind": "sheet", "sheet": f"rig_{fig}_{part}", "columns": 1, "rows": 1, "fps": 1, "holds": [0],
                "rest": 0, "family": "villagers", "cost": 0,
                "day": f"assets/images/village/iso/rigs/{fig}_{part}.webp",
                "night": f"assets/images/village/iso/rigs/{fig}_{part}_night.webp",
                "anchor": [px // 2, px // 2], "production": True,
            }
    for name, (fig, parts, burst) in RIGS.items():
        order = [part for part, _, _ in parts]
        for flip in (False, True):
            p[f"rig.{name}" + (".left" if flip else "")] = {
                "kind": "rig", "family": "villagers", "cost": 1,
                "parts": [{"art": f"fx.rig.{fig}.{part}", "at": PARTS[fig][part]["at"], "px": PARTS[fig][part]["px"],
                           "motion": motion, **({"parent": order.index(parent)} if parent else {})}
                          for part, motion, parent in parts],
                **({"burst": burst} if burst else {}), **({"flip": True} if flip else {}),
                **({"scale": SCALE[name]} if SCALE.get(name, 1) != 1 else {}),
            }
    PRESETS.write_text(json.dumps(p, indent=2) + "\n")  # the file is kept expanded, one field a line


def main() -> None:
    presets()
    for building in {*(k.split("#")[0] for k in PLACES), *TORCHES, "champion_arena", "well"}:
        bp, hp = B / building / "building.json", B / building / "hand.json"
        b, h = json.loads(bp.read_text()), json.loads(hp.read_text())
        h["points"] = {k: v for k, v in h["points"].items() if not k.startswith("g8l25_")}
        b["effects"] = [e for e in b.get("effects", []) if not e["at"].startswith("hand:g8l25_")]
        b["lights"] = [e for e in b.get("lights", []) if not e["at"].startswith("hand:g8l25_")]
        if building in TORCHES:
            h["points"]["g8l25_torch"] = TORCHES[building]
            b["effects"].append({"at": "hand:g8l25_torch", "count": 1, "from": {"rank": 1}, "use": "torch.post"})
            b["lights"].append({"at": "hand:g8l25_torch", "from": {"rank": 1}, "kind": "pool"})
        places = [p for k, v in PLACES.items() if k.split("#")[0] == building for p in v]
        for stage, name, at, use in (p for p in places if p[1] not in OFF):
            key = f"g8l25_{name}_{stage}"
            h["points"][key] = at
            b["effects"].append({"at": f"hand:{key}", **gate(building, stage), "use": use})
        for stage, at in HALL_TORCHES if building == "heroes_hall" else []:
            key = f"g8l25_torch_{stage}"
            h["points"][key] = at
            b["effects"].append({"at": f"hand:{key}", "count": 1, **gate(building, stage), "use": "torch.post"})
            b["lights"].append({"at": f"hand:{key}", **gate(building, stage), "kind": "fire"})
        if building == "champion_arena":
            # pass 2 (verdict-anim-5): the code-drawn beam over the arena's barrel was a flat vector ray: a painted
            # brazier flame burns on the barrel instead (the ray painted in the mythic sprite stays, it is the sprite)
            b["lights"] = [e for e in b["lights"] if e["kind"] != "beam"]
            h["points"]["g8l25_brazier"] = [446, 815]
            b["effects"].append({"at": "hand:g8l25_brazier", "count": 1, "from": {"rank": 5}, "use": "brazier.small"})
        if building == "well":
            # pass 2: the rough well glowed on all sides; only its lights on the torch's side (left) stay
            b["lights"] = [e for e in b["lights"] if e["at"] not in ("hand:lit_rough_1", "hand:lit_rough_2")]
        h["points"] = dict(sorted(h["points"].items()))
        bp.write_text(json.dumps(b) + "\n")
        hp.write_text(json.dumps(h) + "\n")
        print(building)


if __name__ == "__main__":
    main()
