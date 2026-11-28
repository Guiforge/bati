#!/usr/bin/env python3
"""G8L-41 crops: before | after at 3x (nearest), one image per box. Run from the repo root after stills.sh before/after.

    python3 docs/architecture/engine/g8-look/tracks/g8l-41/crops.py
"""
import sys
from pathlib import Path

from PIL import Image

D = Path("docs/architecture/engine/g8-look/tracks/g8l-41")
# name: (still, x, y, w, h) in still px (the CLI's size, scale 1)
BOXES = {
    "forge": ("level-12-day", 190, 195, 150, 140),
    "wizard_tower": ("level-12-day", 0, 75, 120, 150),
    "watchtower": ("level-12-day", 420, 460, 66, 110),
    "figure": ("level-12-day", 390, 600, 60, 50),
    "night": ("level-12-night", 230, 400, 160, 150),
}


def main(names):
    for name in names or BOXES:
        still, x, y, w, h = BOXES[name]
        tiles = [Image.open(D / f"{tag}-{still}.png").convert("RGB").crop((x, y, x + w, y + h)) for tag in ("before", "after")]
        out = Image.new("RGB", (w * 6 + 6, h * 3), (20, 20, 20))
        for i, t in enumerate(tiles):
            out.paste(t.resize((w * 3, h * 3), Image.NEAREST), (i * (w * 3 + 6), 0))
        out.save(D / f"crop3x-{name}-{still}-before-after.png")
        print("ok", name)


if __name__ == "__main__":
    main(sys.argv[1:])
