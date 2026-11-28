"""G8L-19: write each trophy's sign of life (signs.json) into its building.json and hand.json.

signs.json: building -> [preset, count, {stage: art point}]. Each stage gets a `sign_<preset>_<stage>` point and an
effects entry gated from that stage's first rank until the next stage's. Earlier `sign_` entries are replaced.
"""
import json
import re

ORDER = ("rough", "solid", "grand", "legendary", "mythic")
signs = json.load(open("docs/architecture/engine/g8-look/tracks/g8l-19/signs.json"))
for bid, rows in signs.items():
    bpath, hpath = f"content/village/buildings/{bid}/building.json", f"content/village/buildings/{bid}/hand.json"
    b, h = json.load(open(bpath)), json.load(open(hpath))
    ts = open(f"content/village/generated/buildings/{bid}.ts").read()
    ranks = {m[1]: int(m[0]) for m in re.findall(r'from: \{ rank: (\d+) \}, stage: "(\w+)"', ts)}
    stages = [s for s in ORDER if s in ranks]
    h["points"] = {k: v for k, v in h["points"].items() if not k.startswith("sign_")}
    effects = [e for e in b.get("effects", []) if not e["at"].startswith("hand:sign_")]
    for use, count, at in rows:
        for s, p in ((s, p) for s, p in at.items() if s in ranks):
            name = f"sign_{use.replace('.', '_')}_{s}"
            h["points"][name] = p
            nxt = next((ranks[x] for x in stages[stages.index(s) + 1:]), None)
            e = {"at": f"hand:{name}", "count": count, "from": {"rank": ranks[s]}, "use": use}
            if nxt is not None:
                e["until"] = {"rank": nxt}
            effects.append(e)
    h["points"] = dict(sorted(h["points"].items()))
    b["effects"] = effects
    json.dump(b, open(bpath, "w"))
    json.dump(h, open(hpath, "w"))
