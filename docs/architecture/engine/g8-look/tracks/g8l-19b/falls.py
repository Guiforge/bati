"""G8L-19b: foam sliding down the mythic high road's two painted waterfalls, glints on its pool (art px of mythic.jour.webp)."""
import json

B, H = "content/village/buildings/high_road/building.json", "content/village/buildings/high_road/hand.json"
POINTS = {"sign_falls_mythic_0": [436, 700], "sign_falls_mythic_1": [594, 584], "sign_drops_pool_mythic": [520, 930]}
USES = {"sign_falls_mythic_0": ("falls", 4), "sign_falls_mythic_1": ("falls", 4), "sign_drops_pool_mythic": ("drops", 3)}
b, h = json.load(open(B)), json.load(open(H))
h["points"] = dict(sorted({**h["points"], **POINTS}.items()))
b["effects"] = [e for e in b["effects"] if e["at"][5:] not in POINTS] + [
    {"at": f"hand:{k}", "count": USES[k][1], "from": {"rank": 10}, "use": USES[k][0]} for k in POINTS
]
json.dump(b, open(B, "w"))
json.dump(h, open(H, "w"))
