"""G8L-89 on the keep, no model call: its level 12 gilt cones pulled to aged brass with G8L-85's degild grade (the farm
and barn's), on the two roof cones only (the lit windows and the beacon keep their colour), day and night; every
crown x KEEP_SCALE (building.json), so it grows from 10 to 12 as before, smaller.

    python3 -I keep89.py apply      # from wave 19's files, snapshotted on the first run under WORK/w19
"""
import json, pathlib, shutil, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path.insert(0, str(HERE.parent / "g8l-85"))
import degild85 as D  # noqa: E402
from PIL import Image  # noqa: E402

B = ROOT / "content/village/buildings/keep"
WORK = pathlib.Path.home() / ".cache/g8l89/work/w19"
ROOFS = [(176, 10, 420, 262), (390, 200, 490, 345)]  # canvas px: the main cone and the turret's (not the beacon)
D.PULL["keep"], D.KEEP["keep"] = (0.45, 0.8), []  # (saturation x, value x) at full gild: aged brass
KEEP_SCALE = 0.85
SCALE_W19 = 1.36


def orig(name):
    WORK.mkdir(parents=True, exist_ok=True)
    o = WORK / f"keep-{name}"
    if not o.exists():
        shutil.copyfile(B / name, o)
    return o


def apply():
    for kind in ("jour", "nuit"):
        im = Image.open(orig(f"keep.{kind}.webp")).convert("RGBA")
        for b in ROOFS:
            im.paste(D.degild("keep", im.crop(b)), b[:2])
        im.save(B / f"keep.{kind}.webp", "WEBP", quality=90, method=6)
    bj = B / "building.json"
    t = orig("building.json").read_text()  # the file's own format kept: only the crowns' scale changes
    bj.write_text(t.replace(f'"scale": {SCALE_W19}', f'"scale": {round(SCALE_W19 * KEEP_SCALE, 4)}'))
    pp = B / "provenance.json"
    p = json.loads(pp.read_text())
    tag = " G8L-89: the gilt cones pulled to aged brass (docs/architecture/engine/g8-look/tracks/g8l-89/keep89.py, G8L-85's degild grade, no model call)."
    for kind in ("jour", "nuit"):
        e = p[f"content/village/buildings/keep/keep.{kind}.webp"]
        e["how"] = e["how"].split(" G8L-89:")[0] + tag
    pp.write_text(json.dumps(p, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    {"apply": apply}[sys.argv[1]]()
