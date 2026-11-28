"""G8L-21: wires the finale's scenery (levels 10, 11, 12) into content/village/map/{art,decor}.json, idempotently.

    python3 -I apply.py

Then `npx biome format --write content/village/map/art.json content/village/map/decor.json` and `npm run -s content`.
Every piece is a decor prop with `from`/`until` (the G8L-07 mechanism): nothing in game data, unlock rules or copy.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[6]
ART = ROOT / "content/village/map/art.json"
DECOR = ROOT / "content/village/map/decor.json"
ACC = "assets/images/village/iso/accessoires"

# name -> (day, night)
PAINTINGS = {
    "piece_monument": (f"{ACC}/piece_monument.webp", f"{ACC}/piece_monument.nuit.webp"),
    "piece_monument_chantier": (f"{ACC}/piece_monument_chantier.webp", f"{ACC}/piece_monument_chantier.nuit.webp"),
    "piece_monument_fondation": (f"{ACC}/piece_monument_fondation.webp", f"{ACC}/piece_monument_fondation.nuit.webp"),
}

def prop(name, cell, frm, until=None, footprint=(1, 1), foot=None):
    return {"building": None, "cell": list(cell), "foot": foot, "footprint": list(footprint), "from": frm,
            "id": f"decor:{name}@{cell[0]},{cell[1]}", "mirror": None, "name": name, "offIsland": None,
            "onTop": None, "roofOffset": None, "until": until}


# G8L-21b: the capstone's square at the end of the north street, in the one clear column of the top of the frame:
# between the sacred grove (painted to X 110) and the wizard tower (from X 190), above the training ground's iron
# figure (its top at Y -30 under the square's front corner). The canvas foot is the square's front corner, set so the
# sword's tip meets the level 12 opening's top (Y -244); the footprint is the one free cell under the square, (0, -7):
# the square also paves the end of the wizard tower's access path, which stays walkable (decor blocks "stop" only).
MONUMENT = [0, -7]
MONUMENT_FOOT = [1.92, -4.58]  # round 3: the dressed sprite reaches 7 dp higher, the foot moved down by as much

# Level 10: the square laid out (paving, the lowest step and two open courses of the pedestal, stone blocks, a cart, two
# iron lantern posts) and four iron lanterns (`lanterne_2`; `lanterne_1` is a camp prop, level 1 cells only) along the
# north street from the square to it. Level 11: the statue half uncovered in its scaffold, a banner going up, one
# brazier lit. Level 12: the bronze hero on its stepped pedestal, wine-red banners behind, two iron braziers burning.
# The lanterns keep to the street's east side above (1, 0): the barn's shadow reaches its west side (validate).
# Level 2 and level 7 (the flat steps of G8L-21): a market stall by the bonfire at 2, a second stall at the
# foot of the north street at 7. `until` is exclusive: a prop shows while from <= level < until.
LANTERNS = [(-1, 2), (1, 0), (1, -2), (1, -3)]

PROPS = [
    prop("etal_1", (10, 9), 2),
    prop("etal_1", (1, -1), 7),
    *[prop("lanterne_2", c, 10) for c in LANTERNS],
    prop("piece_monument_fondation", MONUMENT, 10, 11, (1, 1), MONUMENT_FOOT),
    prop("piece_monument_chantier", MONUMENT, 11, 12, (1, 1), MONUMENT_FOOT),
    prop("piece_monument", MONUMENT, 12, None, (1, 1), MONUMENT_FOOT),
]
# every id this track ever wrote, so a rerun replaces them all (round 1 put masts and the monument elsewhere)
OLD_IDS = {"decor:piece_mat@1,-6", "decor:piece_mat@1,-4", "decor:piece_mat@1,-2", "decor:piece_mat@-1,-2",
           "decor:lanterne_2@-1,0", "decor:lanterne_2@-1,-2", "decor:caisses_1@-1,-1", "decor:caisses_1@0,3", "decor:piece_monument@1,-5",
           "decor:piece_monument_chantier@1,-5", "decor:piece_monument@0,-6", "decor:piece_monument_chantier@0,-6"}


def main():
    art = json.loads(ART.read_text())
    art["decor"].pop("piece_mat", None)  # round 1's masts are gone (their gold lamps read modern)
    for name, (day, night) in PAINTINGS.items():
        art["decor"][name] = {"day": day, "night": night, "production": True}
    art["decor"] = dict(sorted(art["decor"].items()))
    ART.write_text(json.dumps(art, indent=2) + "\n")
    decor = json.loads(DECOR.read_text())
    ours = {p["id"] for p in PROPS} | OLD_IDS
    decor["props"] = [p for p in decor["props"] if p["id"] not in ours] + PROPS
    DECOR.write_text(json.dumps(decor, indent=2) + "\n")
    print(len(PROPS), "props")


if __name__ == "__main__":
    main()
