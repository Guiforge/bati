"""G8L-48: the monument leaves the campfire's plot and stands as its own building at cell (10, 18). 0 $, content only.

    python3 -I docs/architecture/engine/g8-look/tracks/g8l-48/monument.py

1. content/village/buildings/monument/: its three paintings (git mv from the campfire's folder, provenance carried),
   building.json with the campfire's three crowns as they ship (G8L-35, G8L-40: 1.3 times, same anchor, braziers and
   lanterns), no stage (it has no player rank), masks.json (canvas, a mask per crown, a full-cell contact for its yard),
   hand.json (the six brazier and lantern points).
2. The campfire loses its crowns, their masks and points: it draws its own ladder at every level.
3. layout.json places it at (10, 18), the owner's place D (spike G8L-45). No step: it stands from its first crown.
Then `biome format --write` on the JSON it touched. Run once: the second run finds the paintings moved.
"""
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[6]
B = ROOT / "content/village/buildings"
C, M = B / "campfire", B / "monument"
MAP = ROOT / "content/village/map"
VISUALS = ("monument_fondation", "monument_chantier", "monument")
PLACE = [10, 18]


def load(p):
    return json.loads(p.read_text())


def dump(p, d):
    p.write_text(json.dumps(d, ensure_ascii=False) + "\n")


def main():
    M.mkdir(exist_ok=True)
    for v in VISUALS:
        for s in ("jour", "nuit"):
            subprocess.run(["/usr/bin/git", "mv", str(C / f"{v}.{s}.webp"), str(M / f"{v}.{s}.webp")], cwd=ROOT, check=True)

    b = load(C / "building.json")
    crowns = b.pop("crowns")
    dump(C / "building.json", b)
    names = sorted({g["at"][5:] for c in crowns for g in c["effects"] + c["lights"]})

    hand = load(C / "hand.json")
    dump(M / "hand.json", {"offsets": {}, "points": {n: hand["points"].pop(n) for n in names}})
    dump(C / "hand.json", hand)

    masks = load(C / "masks.json")
    moved = {v: masks["masks"].pop(v) for v in VISUALS}
    dump(C / "masks.json", masks)
    dump(M / "masks.json", {
        "canvas": [576, 1024],
        # the plinth covers its cell: the yard's patch goes round the whole footprint
        "contact": [[0, 0], [1, 0], [1, 1], [0, 1]],
        "masks": moved,
        "points": {},
        "top": 31,
    })

    prov = load(C / "provenance.json")
    mine = {}
    for k in [k for k in prov if any(f"/{v}." in k for v in VISUALS)]:
        e = prov.pop(k)
        if "derived_from" in e:
            e["derived_from"] = e["derived_from"].replace("/campfire/", "/monument/")
        e["how"] = e.get("how", "") + " G8L-48: moved with its crown from the campfire's folder to the monument's."
        mine[k.replace("/campfire/", "/monument/")] = e
    dump(C / "provenance.json", prov)
    dump(M / "provenance.json", dict(sorted(mine.items())))

    dump(M / "building.json", {
        "banner": False,
        "crowns": crowns,
        "effects": [],  # validate hands the raw file to the effects check, which reads both lists
        "footprint": [1, 1],
        "id": "monument",
        "lights": [],
        "stages": {},
    })

    layout = load(MAP / "layout.json")
    layout["placements"] = sorted(layout["placements"] + [{"building": "monument", "at": PLACE}], key=lambda p: p["building"])
    dump(MAP / "layout.json", layout)

    files = [C / f for f in ("building.json", "hand.json", "masks.json", "provenance.json")]
    files += [M / f for f in ("building.json", "hand.json", "masks.json", "provenance.json")] + [MAP / "layout.json"]
    subprocess.run(["npx", "biome", "format", "--write", *map(str, files)], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
