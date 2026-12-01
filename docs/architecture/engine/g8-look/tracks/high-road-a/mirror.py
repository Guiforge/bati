"""High road option A: mirror the building so its deck runs along gx (content/village/buildings/high_road).

usage: python3 mirror.py [--check]

A screen mirror swaps gx and gy: the 1x2 plot becomes 2x1, so the bridge painted across gy can carry the grand route
(row 10) over the stream (column 2). Everything that holds an x in the painting's pixels flips with it:
- the ten stage paintings {rough,solid,grand,legendary,mythic}.{jour,nuit}.webp, flipped left-right (WebP q90);
- building.json: each stage anchor x -> W - x, footprint [1, 2] -> [2, 1];
- hand.json: every point x -> W - x, every offset (teaserAt) dx -> -dx;
- masks.json: every stage mask row reversed, every named point x -> W - x, the contact polygon (footprint cells,
  u along gx and v along gy) [u, v] -> [v, u];
- provenance.json: each stage entry says it derives from the original by this flip.
The elements (gags, teasers) are small props drawn upright; they are not flipped, only their slots move with the hand.
Run once: provenance.json marks the flip and a second run refuses, so the paintings never flip back by accident.
"""

import json
import os
import re
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../../..")
DIR = os.path.join(ROOT, "content/village/buildings/high_road")
STAGES = ["rough", "solid", "grand", "legendary", "mythic"]
LIGHTS = ["jour", "nuit"]
MARK = "Mirrored left-right by docs/architecture/engine/g8-look/tracks/high-road-a/mirror.py"


def load(name):
    with open(os.path.join(DIR, name)) as f:
        return json.load(f)


def save(name, data):
    with open(os.path.join(DIR, name), "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def num(v):
    return str(int(v)) if float(v).is_integer() else str(v)


def flip_row_hex(row, w):
    bits = bin(int(row, 16))[2:].zfill(len(row) * 4)[:w][::-1]
    bits = bits.ljust(len(row) * 4, "0")
    return format(int(bits, 2), "x").zfill(len(row))


def flip_mask(m):
    row = -(-m["w"] // 4)
    rows = [m["bits"][r * row : (r + 1) * row] for r in range(m["h"])]
    return {**m, "bits": "".join(flip_row_hex(r, m["w"]) for r in rows)}


def main():
    prov = load("provenance.json")
    keys = [f"content/village/buildings/high_road/{s}.{l}.webp" for s in STAGES for l in LIGHTS]
    if any(MARK in prov.get(k, {}).get("how", "") for k in keys):
        sys.exit("already mirrored (provenance.json says so): refusing to flip back")
    if "--check" in sys.argv:
        print("not mirrored yet")
        return

    masks = load("masks.json")
    W = masks["canvas"][0]

    for k in keys:
        path = os.path.join(ROOT, k)
        im = Image.open(path)
        assert im.size[0] == W, (k, im.size)
        im.transpose(Image.FLIP_LEFT_RIGHT).save(path, "WEBP", quality=90, method=6)

    # JSON edits in place, number by number, so the files keep their formatting
    def edit(name, fn):
        path = os.path.join(DIR, name)
        with open(path) as f:
            text = f.read()
        with open(path, "w") as f:
            f.write(fn(text))

    pair = re.compile(r'("(\w+)": \[)(-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)\]')

    def building(text):
        assert '"footprint": [1, 2]' in text
        text = text.replace('"footprint": [1, 2]', '"footprint": [2, 1]')
        return pair.sub(lambda m: f"{m[1]}{num(W - float(m[3]))}, {m[4]}]" if m[2] == "anchor" else m[0], text)

    def hand(text):
        head, tail = text.split('"points"')
        head = pair.sub(lambda m: f"{m[1]}{num(-float(m[3]))}, {m[4]}]", head)  # offsets: dx -> -dx
        return head + '"points"' + pair.sub(lambda m: f"{m[1]}{num(W - float(m[3]))}, {m[4]}]", tail)

    def mask_file(text):
        for s, m in masks["masks"].items():
            text = text.replace(m["bits"], flip_mask(m)["bits"])
        for n, (x, y) in masks.get("points", {}).items():
            text = text.replace(f'"{n}": [{x}, {y}]', f'"{n}": [{num(W - x)}, {y}]')
        start = text.index('"contact"')
        end = text.index("]\n  ]", start) + 5
        contact = re.sub(
            r"\[(-?[\d.]+), (-?[\d.]+)\]", lambda m: f"[{m[2]}, {m[1]}]", text[start:end]
        )
        return text[:start] + contact + text[end:]

    edit("building.json", building)
    edit("hand.json", hand)
    edit("masks.json", mask_file)

    for k in keys:
        prov[k]["how"] = (
            f"{prov[k]['how']} {MARK} (option A, 2026-12-01): the deck runs along gx over the stream on the grand "
            "route; derived from the original by that flip only, no new generation."
        )
    save("provenance.json", prov)
    print("mirrored", len(keys), "paintings, building.json, hand.json, masks.json, provenance.json")


if __name__ == "__main__":
    main()
