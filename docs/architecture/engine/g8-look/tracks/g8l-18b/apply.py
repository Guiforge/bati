# G8L-18b: the portrait layout, applied to content/village/map/{layout,decor}.json (run once from the repo root,
# then `npx biome format --write` both files). Moves, access paths, and each moved building's decor beside it.
import json, re

L = "content/village/map/layout.json"
D = "content/village/map/decor.json"
lay = json.load(open(L))
moves = {
    "wizard_tower": [0, -5],
    "champion_arena": [-8, -6],
    "windmill": [-8, -1],
    "farm": [-1, 4],
}
for p in lay["placements"]:
    if p["building"] in moves:
        p["at"] = moves[p["building"]]
acc = lay["island"]["access"]
druid = acc["druid_grove"]
north = druid[: druid.index([0, -3]) + 1]
barn = acc["barn"]
old_windmill = acc["windmill"]
acc["wizard_tower"] = north + [[0, -4]]
# up the north street to gy -6, then west to the arena's +gx (front) face: a row of its own, so no cell of it shows
# at the windmill's tier 4 cut off from the rest (iso-layout: the path is one piece at every tier)
acc["champion_arena"] = druid[: druid.index([-1, -4]) + 1] + [[-1, -5], [-1, -6], [-2, -6], [-3, -6], [-4, -6], [-5, -6]]
acc["windmill"] = barn[: barn.index([-4, 1]) + 1] + [[-5, 1], [-6, 1], [-7, 1]]
acc["farm"] = old_windmill[: old_windmill.index([0, 7]) + 1]
# isoLayout's contract: every access cell is a drawn path (ground "path" or "bridge"), each next to the one before,
# the last one beside the footprint
for k in moves:
    for x, y in acc[k]:
        if lay["ground"][y - lay["origin"]][x - lay["origin"]] not in ("path", "bridge"):
            lay["ground"][y - lay["origin"]][x - lay["origin"]] = "path"
# a moved footprint never stands on a drawn path (isoLayout: every footprint on grass)
import json as _j
for k, at in moves.items():
    w, h = _j.load(open(f"content/village/buildings/{k}/building.json"))["footprint"]
    for i in range(w):
        for j in range(h):
            row = lay["ground"][at[1] + j - lay["origin"]]
            if row[at[0] + i - lay["origin"]] == "path":
                row[at[0] + i - lay["origin"]] = "grass"
# the wizard tower's old spur east of the dragon's road leads nowhere now: grass, or it shows cut off at tier 5
for x, y in ([15, 3], [16, 3], [16, 2]):
    lay["ground"][y - lay["origin"]][x - lay["origin"]] = "grass"
# the edge decor (decor.json `edge`) is then rewritten by edge.ts from lisiereChoix's rules
# from derive.ts: every building whole, 15 % at most into levels 2 to 4, 8 % after
lay["zoom"]["openingSpan"] = [386, 386, 431, 442, 480, 521, 562, 562, 562, 562, 562, 562]
open(L, "w").write(json.dumps(lay, ensure_ascii=False))
# (paliers.py then rewrites `levels` from the new plots: run it after this script)

dec = json.load(open(D))
# old id -> new cell
to = {
    "decor:bottes_de_foin_1@-2,12": [-2, 5],
    "decor:sacs_de_grain_3@0,13": [-2, 6],
    "decor:potager_1@1,15": [-3, 4],
    "decor:poulailler_2@-2,14": [-3, 6],
    "decor:epouvantail_2@0,17": [-3, 5],
    "decor:renard_1@-4,8": [-2, 3],
    "decor:sacs_de_grain_1@-1,8": [-6, 0],
    "decor:charrette_1@-2,6": [-8, 1],
    "decor:menhir_2@17,1": [0, -8],
    "decor:tonneaux_3@4,18": [-4, -7],
    "decor:cloture_1@10,19": [-8, -3],
}
seen = set()
for k in ("props",):
    for p in dec[k]:
        c = to.get(p["id"])
        if c is None:
            continue
        seen.add(p["id"])
        dx, dy = c[0] - p["cell"][0], c[1] - p["cell"][1]
        p["cell"] = c
        if p.get("foot"):
            p["foot"] = [round(p["foot"][0] + dx, 2), round(p["foot"][1] + dy, 2)]
        p["id"] = re.sub(r"@.*$", f"@{c[0]},{c[1]}", p["id"])
assert seen == set(to), set(to) - seen
open(D, "w").write(json.dumps(dec, ensure_ascii=False))

# each moved building's walk targets (places.json) beside its new door, edited as text to keep the file's layout
P = "content/village/map/places.json"
txt = open(P).read()
for k, v in {
    "champion_arena": "[[-5, -5], [-5, -4], [-4, -5]]",
    "farm": "[[-2, 7], [-3, 7]]",
    "windmill": "[[-6, 1], [-5, 1]]",
    "wizard_tower": "[[1, -4]]",
}.items():
    txt, n = re.subn(r'("%s": \{\n\s+"cells": )\[[^\n]*\]' % k, lambda m: m.group(1) + v, txt, count=1)
    assert n == 1, k
open(P, "w").write(txt)
