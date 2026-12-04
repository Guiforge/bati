#!/usr/bin/env python3
"""Writes `levels` and `steps` of content/village/map/layout.json (L7: the village grows outward).

    python3 scripts/layout/paliers.py            # rewrite the file
    python3 scripts/layout/paliers.py --check    # exit 1 and name the top-level keys that differ, nothing written
    python3 scripts/layout/paliers.py --plan     # print the island of each tier, nothing written

Positions never change between tiers; only what is revealed does. A building's PLOT tier is `PLOT`
below. A cell's tier is then:
  - its plot, with 2 cells of ground round it, and its path to the fire (path cells, 1 cell round them)
    at the plot's tier; the wall's sections and the fields at theirs;
  - any other cell of the land: the tier of the nearest such cell plus one when it touches it; two cells or more away it is the
    countryside, tiers 10 to 12;
  - then the minimax pass: a cell is never earlier than the cheapest way to it from the fire, so every
    tier's island is one piece joined to the fire (a growing island never recedes by construction).
Cells outside the land stay null. The keys of `steps` are the same table: the tier a building's stages
start at in the demo (stadeDemo).
"""
import heapq
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
# An optional file argument points it at another copy of the layout (the tests'); no argument keeps the committed one.
PATH = pathlib.Path(next((a for a in sys.argv[1:] if not a.startswith("--")), ROOT / "content/village/map/layout.json"))

# The tier each building's plot joins the island: outward from the fire, the camp first.
PLOT = {
    "campfire": 1, "tent": 1, "training_dummy": 1, "heroes_hall": 1, "well": 1,
    "forge": 2, "archery_range": 2, "fountain": 2,
    "farm": 3, "armory": 3, "quarry": 3,
    "windmill": 4, "wizard_tower": 4,
    "barn": 5, "druid_grove": 5,
    "castle_wall": 4, "watchtower": 4,
    "observatory": 7,
    "high_road": 8, "dragon_lair": 8,
    "champion_arena": 9,
}
# The wall's stages keep starting at tier 6 (palisade through tier 6, the locked corner's look); its plot only joins earlier.
ETAPES_A_PART = {"castle_wall": 6, "watchtower": 6}
# (17, 9) is the wall's corner cell, under the armory's shadow: it joins with the armory (tier 3) so that shadow never hangs over the void.
# (17, 10) and (17, 11), the rest of the gate, join with it (G8L-14): the archery range left the east square, so no tier 2 ground closes them in any more.
RETENUES = {(17, 9): 3, (17, 10): 3, (17, 11): 3, (18, 14): 7, (18, 15): 7, (18, 16): 7, (19, 16): 7, (19, 17): 7, (19, 18): 7, (18, 17): 7, (18, 18): 7, (18, 13): 7, (19, 13): 8, (16, 15): 7, (11, 17): 7, (12, 17): 7, (8, 17): 8, (9, 17): 7, (10, 17): 7, (19, 10): 7}
# The west road (gx -4) and its way round to the second bridge at [2, 10] join the island at tier 1: the grove's
# margin shows the north end of that road from tier 1, and the road must reach the street over a path of its own.
RETENUES.update({(-4, y): 1 for y in range(-1, 8)})
RETENUES.update({(x, 7): 1 for x in range(-3, 2)})
RETENUES.update({(x, 2): 1 for x in range(1, 5)})  # the north street's way over the first bridge, for the barn's margin
RETENUES.update({(13, 5): 1, (14, 5): 1})  # the dragon lair's margin shows the road at gx 14, which must join the street
# G8L-18b: the arena left the south, so nothing holds the south road's cell (12, 18) back: it would show at tier 5, cut
# off from the gate's path (12, 17), which joins at 7. It joins with it.
RETENUES.update({(12, 18): 7})
RETENUES.update({(1, 8): 1, (1, 9): 1, (1, 10): 1, (2, 10): 1})
# The levels the owner validated on the phone (2026-12-03), held where the rule now gives another tier. The building moves
# of 14eb98f95 (tent) to fdb9056bd (heroes hall revert) edited `placements` by hand and never re-ran this script, so the
# shipped island kept its earlier tiers round the moved plots; this table is that shipped island, cell for cell.
# shortcut: frozen cells do not follow a later move; drop a building's cells here when `engine move` moves it again.
SHIPPED = {
    1: [(5, 3), (5, 4), (5, 5), (1, 6), (1, 11)],
    2: [(6, 1), (7, 1), (1, 3), (2, 3), (3, 3), (1, 4), (1, 5), (15, 6), (15, 7), (0, 12), (1, 12), (2, 12), (3, 12), (4, 12)],
    3: [(4, -3), (8, 1), (9, 1), (12, 2), (12, 3), (12, 4), (15, 8), (15, 9), (16, 10), (18, 10), (16, 11), (18, 11)],
    4: [(15, 4), (16, 4), (17, 4), (18, 4), (19, 4), (16, 5), (17, 5), (18, 5), (17, 6), (-2, 8), (-1, 8)],
    5: [(-3, 0), (-2, 0), (10, 2), (11, 2), (15, 3), (16, 3), (17, 3), (18, 3), (19, 3), (-3, 9), (-2, 9), (-1, 9), (-1, 10), (-1, 11), (-1, 12), (1, 13)],
    7: [(-8, 3), (-7, 3), (-6, 3), (-8, 4), (-7, 4), (-6, 4), (-5, 4), (-8, 5), (-7, 5), (-6, 5), (-5, 5)],
    8: [(13, 4), (14, 4)],
    9: [(-5, -5), (-4, -5), (-3, -5), (15, 2)],
    10: [(16, 0), (16, 2), (17, 2), (18, 2), (19, 2), (-3, 10), (-2, 10), (-4, 11), (-3, 11), (-2, 11), (0, 13)],
    11: [(17, -1), (17, 0), (17, 1), (18, 1), (19, 1), (-1, 13)],
    12: [(18, 0), (19, 0)],
}
RETENUES.update({c: t for t, cs in SHIPPED.items() for c in cs})
REMPART = 4  # the south corner (gate, L of wall, road, field) arrives at tier 4, where the painted `.t1-3` ground bands give way
CHAMPS = 4
MARGE_PLOT = 2
MARGE_CHEMIN = 1


def charger():
    L = json.loads(PATH.read_text())
    return L, {p.parent.name: json.loads(p.read_text())["footprint"] for p in (ROOT / "content/village/buildings").glob("*/building.json")}


def main():
    L, emp = charger()
    debut = L["origin"]
    n = L["size"]
    cases = [(x, y) for y in range(debut, debut + n) for x in range(debut, debut + n)]
    sol = {(x, y): L["ground"][y - debut][x - debut] for x, y in cases}
    # Land: the cells that had a level (null stays null).
    terre = {c for c in cases if L["levels"][c[1] - debut][c[0] - debut] is not None}
    coin = {p["building"]: p["at"] for p in L["placements"]}

    def plot(code):
        gx, gy = coin[code]
        w, d = emp[code]
        return [(gx + i, gy + j) for i in range(w) for j in range(d)]

    def voisins(c):
        return [(c[0] + dx, c[1] + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if (c[0] + dx, c[1] + dy) in sol]

    def chemin(c):
        return sol.get(c) in ("path", "bridge")

    feu = plot("campfire")
    autour = {v for f in feu for v in voisins(f)}

    def acces(cs):
        dep = [v for c in cs for v in voisins(c) if chemin(v)]
        prev = {d: None for d in dep}
        q = list(dep)
        while q:
            c = q.pop(0)
            if c in autour:
                r, p = [], c
                while p:
                    r.append(p)
                    p = prev[p]
                return r
            for v in voisins(c):
                if chemin(v) and v not in prev:
                    prev[v] = c
                    q.append(v)
        return []

    def disque(c, m):
        return [(c[0] + dx, c[1] + dy) for dx in range(-m, m + 1) for dy in range(-m, m + 1)]

    brut = {}  # cell -> earliest hull tier

    def poser(cs, t, m):
        for c in cs:
            for v in disque(c, m):
                if v in terre and brut.get(v, 99) > t:
                    brut[v] = t

    for code, t in PLOT.items():
        cs = plot(code)
        poser(cs, t, MARGE_PLOT)
        poser(acces(cs), t, MARGE_CHEMIN)
    # A plot never joins before its own tier, whatever hull of a neighbour reaches it.
    for code, t in PLOT.items():
        for c in plot(code):
            brut[c] = t
    if "northStreet" in L:  # the street's cells (scripts/layout/rue.py) join with the first building they lead to
        poser([tuple(p) for p in L["northStreet"]["cells"]], L["northStreet"]["level"], 1)
    poser([tuple(p) for p in L["rampart"]], REMPART, 1)
    for gx, gy, w, h in L["fields"]:
        poser([(gx + i, gy + j) for i in range(w) for j in range(h)], CHAMPS, 1)

    # Rule 6: the quarter slots inside the village (docs/designs/village/layout/slots.json, written by slots.py) open
    # from tier 6 and up: the box with 1 cell round it, and the shortest way over land to what is already there.
    slots = ROOT / "docs/designs/village/layout/slots.json"
    if slots.exists():
        for sl in sorted((x for x in json.loads(slots.read_text())["slots"] if x["kind"] == "quartier"), key=lambda x: x["tier"]):
            x0, y0, x1, y1 = sl["box"]
            boite = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
            dedans = {v for c in boite for v in disque(c, 1)}
            prev, q, fin = {c: None for c in boite}, list(boite), None
            while q and fin is None:
                c = q.pop(0)
                for v in voisins(c):
                    if v in terre and v not in prev:
                        prev[v] = c
                        if brut.get(v, 99) <= sl["tier"] and v not in dedans:
                            fin = v
                            break
                        q.append(v)
            poser(boite, sl["tier"], 1)
            while fin is not None:
                if brut.get(fin, 99) > sl["tier"]:
                    brut[fin] = sl["tier"]
                fin = prev[fin]
    # The two path bits beside the south gate that the locked crop `porte` (tier 6) never showed: held at their old tiers.
    for c, t in RETENUES.items():
        if c in terre:
            brut[c] = t
    # The rest: the nearest hull cell's tier plus the distance (Chebyshev), cap 12.
    pts = list(brut.items())
    t0 = {}
    for c in terre:
        if c in brut:
            t0[c] = brut[c]
        else:
            d, t = min((max(abs(c[0] - p[0]), abs(c[1] - p[1])), tp) for p, tp in pts)
            # next to a hull: one tier after it; two or more away it is the countryside, 10 to 12
            t0[c] = min(12, t + 1) if d == 1 else min(12, max(t + d, 9 + min(3, d - 1)))

    # Minimax from the fire: tier(c) = min over paths from the fire of the max of t0 along them.
    tier = {}
    tas = [(1, c) for c in feu]
    while tas:
        t, c = heapq.heappop(tas)
        if c in tier:
            continue
        tier[c] = t
        for v in voisins(c):
            if v in terre and v not in tier:
                heapq.heappush(tas, (max(t, t0[v]), v))

    assert set(tier) == terre, f"unreachable land: {sorted(terre - set(tier))[:5]}"
    rows = [[tier.get((x, y)) for x in range(debut, debut + n)] for y in range(debut, debut + n)]

    if "--plan" in sys.argv:
        for t in (1, 3, 6, 9, 12):
            print(f"tier {t}: {sum(1 for v in tier.values() if v <= t)} cells")
        return
    old = json.loads(PATH.read_text())
    L["levels"] = rows
    L["steps"] = dict(sorted({**PLOT, **ETAPES_A_PART}.items()))
    if "--check" in sys.argv:
        diff = sorted(k for k in L.keys() | old.keys() if L.get(k) != old.get(k))
        if diff:
            print("differs:", ", ".join(diff))
            sys.exit(1)
        return
    # One line, then the repo's Biome lays it out as committed (it keeps an object expanded only when its source is).
    # Through stdin under the committed file's name: Biome refuses a path outside the repo (a test's temp copy).
    fmt = subprocess.run(
        [str(ROOT / "node_modules/.bin/biome"), "format", f"--stdin-file-path={ROOT / 'content/village/map/layout.json'}"],
        input=json.dumps(L, ensure_ascii=False) + "\n", capture_output=True, text=True, check=True, cwd=ROOT,
    )
    PATH.write_text(fmt.stdout)
    print("levels and steps written;", {t: sum(1 for v in tier.values() if v <= t) for t in (1, 3, 6, 9, 12)})


if __name__ == "__main__":
    main()
