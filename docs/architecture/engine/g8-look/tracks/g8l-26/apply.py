# G8L-26, the last layout pass: moves, access paths, dead paths, walk targets, displaced decor, the monument and its
# `zoom.landmarks`. Run once from the repo root on G8L-25's map files (`python3 -I <this file>`), then:
#   python3 scripts/layout/paliers.py; edge.ts under jest (see its header); npx tsx derive.ts and write `openingSpan`;
#   UPDATE_ORDRE=1 npx jest iso-profondeur-ordre; npx biome format --write content/village/map; npm run -s content.
import json
import re

L = "content/village/map/layout.json"
D = "content/village/map/decor.json"
P = "content/village/map/places.json"
lay = json.load(open(L))
o = lay["origin"]

# what each buys is in report.md section 2
MOVES = {
    "well": [8, 9],  # camp: from the far south-west to the hall's south-west corner, by the main street
    "training_dummy": [4, 1],  # camp: from the far north-east to the quarry's old plot, above the archery range
    "tent": [3, 8],  # camp: one cell west, so the well's mythic frame leaves the archery range under the ceiling
    "farm": [-2, 2],  # camp: two cells north, so level 3 frames at 1:1 (the farm set its west limit)
    "quarry": [6, -1],  # camp: out of the dummy's new plot, to the dummy's old corner
    # finale: off the axis, to the head of the north street; a row lower than the top, or their shadows leave the grid
    "druid_grove": [0, -6],  # east side, on the tower's old plot, its door on the old tower spur; a row lower keeps its
    # paint off the wizard tower's tap padding (engine-pick-padding)
    "wizard_tower": [4, -6],  # across the stream's head, its own lane up the east bank, its shadow clear of the grove,
    # one cell clear of the grove's paint so its tap padding reaches 48 dp on four edges (engine-pick-padding)
}
MONUMENT = [-3, -5]  # the finale's square on the axis, where the grove stood
MONUMENT_FOOT = [MONUMENT[0] + 1.92, MONUMENT[1] + 2.42]  # the canvas foot keeps its offset from the cell (G8L-21)
LANDMARKS = ["piece_monument_fondation", "piece_monument_chantier", "piece_monument"]

for p in lay["placements"]:
    if p["building"] in MOVES:
        p["at"] = MOVES[p["building"]]

acc = lay["island"]["access"]
before = {tuple(c) for cells in acc.values() for c in cells}


def upto(code, cell):
    cells = acc[code]
    return cells[: cells.index(cell) + 1]


old = {k: list(v) for k, v in acc.items()}
acc["well"] = [[x, 10] for x in range(12, 7, -1)]  # the main street to the well's front
acc["tent"] = [[x, 10] for x in range(12, 3, -1)]  # the main street to the tent's front
acc["training_dummy"] = old["training_dummy"][: old["training_dummy"].index([7, 2]) + 1] + [[6, 2], [5, 2], [4, 2]]
acc["quarry"] = old["quarry"][: old["quarry"].index([7, 2]) + 1] + [[7, 1]]
acc["farm"] = old["druid_grove"][: old["druid_grove"].index([0, 2]) + 1]
acc["druid_grove"] = list(old["wizard_tower"])  # the street's east branch, the tower's old spur, to the grove's south face
# up gx 5, past the quarry's west side, to the tower's east face. Not on gx 3: the stream's band covers [3,0]
# (iso-squelette-niveau1) and the lane's top ran inside the grove's margin (iso-layout: one path at every tier)
acc["wizard_tower"] = old["wizard_tower"][: old["wizard_tower"].index([5, 2]) + 1] + [[5, y] for y in range(1, -7, -1)]
# round 2: the arena stays on its north-west plot (art director, 2026-11-26); its approach along gy -6 is unchanged


def ground(c):
    return lay["ground"][c[1] - o][c[0] - o]


def set_ground(c, k):
    lay["ground"][c[1] - o][c[0] - o] = k


for cells in acc.values():
    for c in cells:
        if ground(c) not in ("path", "bridge"):
            set_ground(c, "path")
after = {tuple(c) for cells in acc.values() for c in cells}
# the south road to the rampart's gap ([12,16]) runs on [12,14] and [12,15]: not the well's alone
keep = {tuple(c) for c in lay["northStreet"]["cells"]} | {tuple(c) for c in lay["grandRoute"]["cells"]} | {(12, 14), (12, 15)}
dead = sorted(before - after - keep)
for c in dead:  # a spur that leads nowhere now is grass (G8L-18b's rule)
    if ground(c) == "path":
        set_ground(c, "grass")
# and the well's old ring, which no access used but which hung on its track (iso-layout: the path is one piece)
for c in [(6, 13), (7, 13), (8, 13), (9, 13), (6, 15), (7, 15), (8, 15)]:
    assert ground(c) == "path", c
    set_ground(c, "grass")
    dead.append(c)
footprint = {}
for k, at in MOVES.items():
    w, h = json.load(open(f"content/village/buildings/{k}/building.json"))["footprint"]
    for i in range(w):
        for j in range(h):
            c = (at[0] + i, at[1] + j)
            assert ground(c) != "path", (k, c)
            footprint[c] = k
lay["zoom"]["landmarks"] = LANDMARKS
open(L, "w").write(json.dumps(lay, ensure_ascii=False))
print("dead paths to grass:", dead)

# decor: the monument's three pieces move with their foot; props under a new footprint go to a freed cell
dec = json.load(open(D))
to = {
    "decor:renard_1@-2,3": [1, 5],  # off the farm's new plot, clear of its walk targets
    "decor:lanterne_2@-1,2": [1, 4],  # off the farm, by the street (at [1,1] and [1,3] walkers passed behind it)
    # a low hay bale holds [1,3]: with the farm gone from beside it, a district house took it and the champion walked
    # behind that (engine-behaviour-plan)
    "decor:bottes_de_foin_2@-3,1": [1, 3],
    "decor:menhir_2@0,-8": [-3, -8],  # out of the grove's shadow
    "decor:chat_1@4,7": [-2, 6],  # the farm's roof cat: its nominal cell left the tent's shadow
    "decor:caisses_2@7,12": [6, 9],  # camp props stay on level 1 cells: by the well's new plot
    "decor:tonneaux_1@6,12": [6, 8],
}
seen = set()
for p in dec["props"]:
    if "piece_monument" in p["name"]:
        p["cell"] = MONUMENT
        p["foot"] = MONUMENT_FOOT
        p["id"] = f"decor:{p['name']}@{MONUMENT[0]},{MONUMENT[1]}"
        continue
    c = to.get(p["id"])
    if c is None:
        assert tuple(p["cell"]) not in footprint, p["id"]
        continue
    seen.add(p["id"])
    if p.get("foot"):
        p["foot"] = [round(p["foot"][0] + c[0] - p["cell"][0], 2), round(p["foot"][1] + c[1] - p["cell"][1], 2)]
    p["cell"] = c
    p["id"] = re.sub(r"@.*$", f"@{c[0]},{c[1]}", p["id"])
assert seen == set(to), set(to) - seen
open(D, "w").write(json.dumps(dec, ensure_ascii=False))

# walk targets beside each moved building's door (the last access cell first), edited as text to keep the file's layout
WALK = {
    "well": "[[8, 10], [7, 9], [9, 9]]",
    "training_dummy": "[[4, 2]]",
    "tent": "[[4, 10], [3, 10], [5, 9], [5, 8], [3, 7]]",
    "quarry": "[[7, 1], [6, 1]]",
    # the farm keeps its walk targets on the barn's path south of its yard, [-2,7] and [-3,7]: on [0,2] and [0,3] the
    # archery range, on [0,5] the tent was drawn over the hens, and beside its hay they found no free loop
    "druid_grove": "[[0, -4], [1, -4], [-1, -6]]",
    "wizard_tower": "[[5, -6], [5, -5]]",
    "champion_arena": "[[-5, -5], [-5, -4], [-5, -6]]",  # [-4, -5] is under the monument's paving now
}
txt = open(P).read()
for k, v in WALK.items():
    txt, n = re.subn(r'("%s": \{\n\s+"cells": )\[[^\n]*\]' % k, lambda m: m.group(1) + v, txt, count=1)
    assert n == 1, k
# the season banner slot and a square walk target south of the fountain stood on the level 1 island only through the
# well's old path ([12,14] stays a path, the south road to the rampart's gap, but joins the island at level 2 now)
txt, n = re.subn(r"\[\[8, 11\], \[13, 14\]\]", "[[8, 11], [14, 13]]", txt)
assert n == 1
old_square = "        [13, 13],\n        [12, 14]\n"
assert old_square in txt
txt = txt.replace(old_square, "        [13, 13],\n        [14, 11]\n")
# the old man sleeps against the tent's east and south faces, two cells west with it
txt = txt.replace('"old_man_asleep": [[7, 9], [6, 10]]', '"old_man_asleep": [[5, 9], [4, 10]]')
open(P, "w").write(txt)
