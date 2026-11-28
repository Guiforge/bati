"""G8L-19: place every building's window and fire lights on what its night painting lights.

For each stage of each building, the warm bright blobs of `<stage>.nuit.webp` become `lit_<stage>_<i>` points in
hand.json and `lights` entries gated from that stage's rank until the next one's. A crystal, a beam or a glyph is
not a warm blob: those entries are kept as written. Run from the repo root, then `npm run content`.
"""
import json
import os
import re

from PIL import Image

ROOT = "content/village/buildings"
STEP = 4  # px per grid cell
MERGE = 30  # px: blobs closer than this are one light
KEEP = 6  # lights per stage at most
FIRE_RED = 58  # mean red minus green above this: a fire, else a window
FIRE_ONLY = {"campfire", "dragon_lair"}  # a flame or lava, never a window, however pale its heart


def hot(px, x, y):
    r, g, b, a = px[x, y]
    return a > 200 and r > 165 and g > 110 and r >= g >= b and r - b > 60


def blobs(path):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    px = im.load()
    gw, gh = w // STEP, h // STEP
    on = [[sum(hot(px, gx * STEP + dx, gy * STEP + dy) for dx in (0, 2) for dy in (0, 2)) >= 2
           for gx in range(gw)] for gy in range(gh)]
    seen = [[False] * gw for _ in range(gh)]
    found = []
    for gy in range(gh):
        for gx in range(gw):
            if not on[gy][gx] or seen[gy][gx]:
                continue
            stack, cells = [(gx, gy)], []
            seen[gy][gx] = True
            while stack:
                x, y = stack.pop()
                cells.append((x, y))
                for nx in (x - 1, x, x + 1):
                    for ny in (y - 1, y, y + 1):
                        if 0 <= nx < gw and 0 <= ny < gh and on[ny][nx] and not seen[ny][nx]:
                            seen[ny][nx] = True
                            stack.append((nx, ny))
            if len(cells) < 3:
                continue
            red = sum(px[x * STEP + 1, y * STEP + 1][0] - px[x * STEP + 1, y * STEP + 1][1] for x, y in cells)
            found.append({
                "x": sum(c[0] for c in cells) / len(cells) * STEP + STEP / 2,
                "y": sum(c[1] for c in cells) / len(cells) * STEP + STEP / 2,
                "n": len(cells),
                "red": red / len(cells),
            })
    found.sort(key=lambda b: -b["n"])
    kept = []
    for b in found:
        near = next((k for k in kept if abs(k["x"] - b["x"]) < MERGE and abs(k["y"] - b["y"]) < MERGE), None)
        if near:
            near["n"] += b["n"]
        else:
            kept.append(b)
    return kept[:KEEP]


for bid in sorted(os.listdir(ROOT)):
    bpath, hpath = f"{ROOT}/{bid}/building.json", f"{ROOT}/{bid}/hand.json"
    building = json.load(open(bpath))
    hand = json.load(open(hpath)) if os.path.exists(hpath) else {"points": {}}
    points = {k: v for k, v in hand.get("points", {}).items() if not k.startswith("lit_")}
    ladder = [(s, building["stages"][s]) for s in ("rough", "solid", "grand", "legendary", "mythic")
              if s in building["stages"]]
    # the stage's first rank, from the generated ladder (the content default when building.json states none)
    ts = open(f"content/village/generated/buildings/{bid}.ts").read()
    ranks = {m[1]: int(m[0]) for m in re.findall(r'from: \{ rank: (\d+) \}, stage: "(\w+)"', ts)}
    lights = [l for l in building.get("lights", []) if l["kind"] not in ("window", "fire")]
    stages = [s for s, _ in ladder if s in ranks]
    for i, s in enumerate(stages):
        art = building["stages"][s]
        for j, b in enumerate(blobs(f"{ROOT}/{bid}/{art['visual']}.nuit.webp")):
            name = f"lit_{s}_{j}"
            points[name] = [round(b["x"]), round(b["y"])]
            entry = {"at": f"hand:{name}", "from": {"rank": ranks[s]},
                     "kind": "fire" if b["red"] > FIRE_RED or bid in FIRE_ONLY else "window"}
            if i + 1 < len(stages):
                entry["until"] = {"rank": ranks[stages[i + 1]]}
            lights.append(entry)
    hand["points"] = dict(sorted(points.items()))
    building["lights"] = lights
    json.dump(hand, open(hpath, "w"), indent=2)
    open(hpath, "a").write("\n")
    json.dump(building, open(bpath, "w"), indent=2)
    open(bpath, "a").write("\n")
    print(bid, len([l for l in lights if l["at"].startswith("hand:lit_")]))
