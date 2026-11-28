"""G8L-67: reads measure.ts's jsonl and prints, per level and state, every building of the north-west quarter (screen
box left of NW_X and above NW_Y, in dp from the scene's top left) with its stage, painted height and width in dp (alpha
over 128 of the stage's day file; the canvas is 140 x 180 dp), its hidden share, and what it hides.

    python3 -I measure.py cover-before.jsonl [all]
"""
import json, pathlib, sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[6]
B = ROOT / "content/village/buildings"
_cache = {}


def painted(stage: str):
    if stage not in _cache:
        f = B / f"{stage}.jour.webp"
        if not f.exists():
            _cache[stage] = (None, None)
        else:
            im = Image.open(f)
            bb = im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
            _cache[stage] = (round((bb[3] - bb[1]) * 180 / im.height), round((bb[2] - bb[0]) * 140 / im.width))
    return _cache[stage]


def main(path, every=False):
    for line in pathlib.Path(path).read_text().splitlines():
        r = json.loads(line)
        bw, bh = r["bounds"]["w"], r["bounds"]["h"]
        print(f"\n== level {r['n']} {r['state']} (scene {round(bw)} x {round(bh)} dp)")
        rows = sorted(r["rows"], key=lambda o: (o["y"], o["x"]))
        for o in rows:
            cx, cy = o["x"] + o["w"] / 2, o["y"] + o["h"]
            if not every and not (cx < bw * 0.5 and cy < bh * 0.55):
                continue
            ph, pw = painted(o["stage"])
            hides = ", ".join(f"{k} {v}" for k, v in sorted(o["hides"].items(), key=lambda kv: -kv[1]))
            by = ", ".join(f"{k} {v}" for k, v in sorted((o["by"] or {}).items(), key=lambda kv: -kv[1]))
            print(f"{o['stage']:32} cell {o['cell']} {o['size']} foot ({round(cx)},{round(cy)}) painted {ph}h x {pw}w "
                  f"hidden {o['hidden']} [{by}] hides [{hides}]")


if __name__ == "__main__":
    main(sys.argv[1], len(sys.argv) > 2)
