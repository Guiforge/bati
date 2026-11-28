"""G8L-19 (A3): the windmill's sail canvas from flat saturated red to a worn brown, shaded, by code.

Red-orange pixels (the canvas; the wooden frame is already brown and the iron grey) are turned toward an umber hue,
their saturation more than halved and their value lowered, so the cloth reads as painted canvas, not plastic.
Run from the repo root: `python3 <this> [--preview DIR]`.
"""
import colorsys
import sys

from PIL import Image

preview = sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv else None
for stage in ("rough", "solid", "grand", "legendary", "mythic"):
    for side in ("jour", "nuit"):
        path = f"content/village/buildings/windmill/elements/sails_{stage}.{side}.webp"
        im = Image.open(path).convert("RGBA")
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                # the canvas: red to orange, saturated
                if (h < 0.06 or h > 0.95) and s > 0.35:
                    h, s, v = 0.075, s * 0.42, v * 0.82
                    r, g, b = (round(c * 255) for c in colorsys.hsv_to_rgb(h, s, v))
                    px[x, y] = (r, g, b, a)
        if preview:
            im.save(f"{preview}/sails_{stage}.{side}.png")
        else:
            im.save(path, "WEBP", quality=92, method=6)
