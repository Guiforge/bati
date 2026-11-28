"""G8L-25: the rigs' presets and where each one works. Points in art px of each stage's painting (a worker's feet, a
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

# rigs.py's parts, `at` = the part's joint in figure px from the feet (anchor 384, 704), px its square
PARTS = {
    "smith": {"body": ([-8, -115], 268), "tool": ([49, -126], 216)},
    "champion": {"body": ([-4, -109], 260), "tool": ([42, -87], 202)},
    "sage": {"body": ([-24, -104], 278), "tool": ([31, -122], 304)},
}
# rig preset: (figure, [(part, motion)] in drawing order, burst at figure px or None)
RIGS = {
    "smith": ("smith", [("tool", "strike"), ("body", "still")], [125, -62]),
    # the sword and the staff over the body: under it, a thin blade raised behind him did not read
    "drill": ("champion", [("body", "still"), ("tool", "cut")], None),
    "elder": ("sage", [("body", "still"), ("tool", "shift")], None),
}

# building: [(stage, name, [x, y], rig preset)]
PLACES = {
    # beside each stage's anvil, facing it: the hammer falls on its face (anvil + 100, + 50 to the right of it)
    "forge": [
        ("rough", "smith", [550, 1015], "rig.smith.left"),
        ("solid", "smith", [530, 965], "rig.smith.left"),
        ("grand", "smith", [615, 915], "rig.smith.left"),
        ("legendary", "smith", [610, 985], "rig.smith.left"),
        ("mythic", "smith", [635, 950], "rig.smith.left"),
    ],
    # a soldier drilling at the post, the post on his sword side
    "training_dummy": [
        ("rough", "drill", [375, 985], "rig.drill"),
        ("solid", "drill", [360, 1000], "rig.drill"),
        ("grand", "drill", [430, 880], "rig.drill"),
        ("legendary", "drill", [420, 850], "rig.drill"),
        ("mythic", "drill", [420, 860], "rig.drill"),
    ],
    # an elder at the hall's door, leaning on his staff
    "heroes_hall": [
        ("rough", "elder", [423, 971], "rig.elder"),
        ("solid", "elder", [660, 900], "rig.elder"),
        ("grand", "elder", [680, 900], "rig.elder"),
        ("mythic", "elder", [640, 960], "rig.elder"),
    ],
}
# the judge's dark trophies by night (arena, fountain, great tree): a torch on a post at the front left of every stage,
# its light spilt on the ground (building: [x, y] art px, shared by its stages, which all stand on one anchor)
TORCHES = {"fountain": [250, 990], "druid_grove": [250, 1010], "champion_arena": [250, 990]}
# the hall had one torch while the campfire stole the show: a torch on a post beside its stairs at solid and grand
HALL_TORCHES = [("solid", [560, 885]), ("grand", [590, 885])]
# figures passing a lit window by night: (building, lit point name, its stage)
WINDOWS = [
    ("heroes_hall", "lit_grand_1", "grand"),
    ("heroes_hall", "lit_mythic_2", "mythic"),
    ("forge", "lit_legendary_0", "legendary"),
    ("forge", "lit_mythic_1", "mythic"),
]


def gate(building: str, stage: str) -> dict:
    lo, hi = (HALL if building == "heroes_hall" else R)[stage]
    out = {"from": {"rank": lo}}
    if hi:
        out["until"] = {"rank": hi}
    return out


def presets() -> None:
    p = json.loads(PRESETS.read_text())
    p = {k: v for k, v in p.items() if not (k.startswith("rig.") or k.startswith("fx.rig."))}
    for fig, parts in PARTS.items():
        for part, (_, px) in parts.items():
            p[f"fx.rig.{fig}.{part}"] = {
                "kind": "sheet", "sheet": f"rig_{fig}_{part}", "columns": 1, "rows": 1, "fps": 1, "holds": [0],
                "rest": 0, "family": "villagers", "cost": 0,
                "day": f"assets/images/village/iso/rigs/{fig}_{part}.webp",
                "night": f"assets/images/village/iso/rigs/{fig}_{part}_night.webp",
                "anchor": [px // 2, px // 2], "production": True,
            }
    p["fx.rig.window.figure"] = {
        "kind": "sheet", "sheet": "rig_window_figure", "columns": 1, "rows": 1, "fps": 1, "holds": [0], "rest": 0,
        "family": "villagers", "cost": 0, "day": "assets/images/village/iso/rigs/window_figure.webp",
        "night": "assets/images/village/iso/rigs/window_figure_night.webp", "anchor": [24, 24], "production": True,
    }
    for name, (fig, parts, burst) in RIGS.items():
        for flip in (False, True):
            p[f"rig.{name}" + (".left" if flip else "")] = {
                "kind": "rig", "family": "villagers", "cost": 1,
                "parts": [{"art": f"fx.rig.{fig}.{part}", "at": PARTS[fig][part][0], "px": PARTS[fig][part][1],
                           "motion": motion} for part, motion in parts],
                **({"burst": burst} if burst else {}), **({"flip": True} if flip else {}),
            }
    p["rig.window"] = {"kind": "rig", "family": "villagers", "cost": 1, "night": True,
                       "parts": [{"art": "fx.rig.window.figure", "at": [0, 0], "px": 30, "motion": "visit"}]}
    PRESETS.write_text(json.dumps(p, indent=2) + "\n")  # the file is kept expanded, one field a line


def main() -> None:
    presets()
    for building in {*PLACES, *TORCHES, *(w[0] for w in WINDOWS)}:
        bp, hp = B / building / "building.json", B / building / "hand.json"
        b, h = json.loads(bp.read_text()), json.loads(hp.read_text())
        h["points"] = {k: v for k, v in h["points"].items() if not k.startswith("g8l25_")}
        b["effects"] = [e for e in b.get("effects", []) if not e["at"].startswith("hand:g8l25_")]
        b["lights"] = [e for e in b.get("lights", []) if not e["at"].startswith("hand:g8l25_")]
        if building in TORCHES:
            h["points"]["g8l25_torch"] = TORCHES[building]
            b["effects"].append({"at": "hand:g8l25_torch", "count": 1, "from": {"rank": 1}, "use": "torch.post"})
            b["lights"].append({"at": "hand:g8l25_torch", "from": {"rank": 1}, "kind": "pool"})
        for stage, name, at, use in PLACES.get(building, []):
            key = f"g8l25_{name}_{stage}"
            h["points"][key] = at
            b["effects"].append({"at": f"hand:{key}", **gate(building, stage), "use": use})
        for stage, at in HALL_TORCHES if building == "heroes_hall" else []:
            key = f"g8l25_torch_{stage}"
            h["points"][key] = at
            b["effects"].append({"at": f"hand:{key}", "count": 1, **gate(building, stage), "use": "torch.post"})
            b["lights"].append({"at": f"hand:{key}", **gate(building, stage), "kind": "fire"})
        for _, lit, stage in (w for w in WINDOWS if w[0] == building):
            key = f"g8l25_window_{lit}"
            h["points"][key] = h["points"][lit]
            b["effects"].append({"at": f"hand:{key}", **gate(building, stage), "use": "rig.window"})
        h["points"] = dict(sorted(h["points"].items()))
        bp.write_text(json.dumps(b) + "\n")
        hp.write_text(json.dumps(h) + "\n")
        print(building)


if __name__ == "__main__":
    main()
